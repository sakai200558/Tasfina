<?php
session_start();
header("Content-Type: application/json; charset=utf-8");
require_once "db.php";
require_once __DIR__ . "/api_notifications.php";


if ($_SERVER["REQUEST_METHOD"] !== "POST") {
    http_response_code(405);
    echo json_encode(["status" => "error", "message" => "許可されていないメソッドです"]);
    exit;
}

$input = json_decode(file_get_contents("php://input"), true);
if (!$input) {
    $input = $_POST;
}

$login_user_id = $_SESSION["user_id"] ?? ($input["created_by"] ?? ($input["user_id"] ?? null));
$approver_id = !empty($input["approver"]) ? (int)$input["approver"] : null;

$title = $input["title"] ?? "";
$start_date = !empty($input["start_date"]) ? $input["start_date"] : null;
$due_date = $input["due_date"] ?? "";
$status = $input["status"] ?? "assigned";
$description = $input["description"] ?? null;
$difficulty_level = isset($input["difficulty_level"]) ? (float)$input["difficulty_level"] : 1.0;
$discomfort_level = isset($input["discomfort_level"]) ? (float)$input["discomfort_level"] : 1.0;
$estimated_hours = isset($input["estimated_hours"]) ? (float)$input["estimated_hours"] : 1.0;
$organization_id = $input["organization_id"] ?? 1;
$department_id = $input["department_id"] ?? 1;

$assignee_ids = [];
if (!empty($input["assignees"]) && is_array($input["assignees"])) {
    $assignee_ids = array_values(array_unique(array_filter(array_map("intval", $input["assignees"]))));
} elseif (!empty($input["assignee"])) {
    $assignee_ids = [(int)$input["assignee"]];
}

$is_busy_day = filter_var($input["is_busy_day"] ?? false, FILTER_VALIDATE_BOOLEAN);
$base_pts = ($estimated_hours * 10) + ($difficulty_level * 5) + ($discomfort_level * 8);
$calculated_burden_pts = $is_busy_day ? ($base_pts * 1.3) : $base_pts;
$calculated_burden_pts = (int)round($calculated_burden_pts);

if (empty($title) || empty($due_date)) {
    echo json_encode(["status" => "error", "message" => "タイトルと期限は必須です"]);
    exit;
}

if (empty($assignee_ids)) {
    echo json_encode(["status" => "error", "message" => "担当者を1人以上選択してください"]);
    exit;
}

$includes_self = in_array((int)$login_user_id, $assignee_ids, true);
if ($includes_self && (empty($approver_id) || $approver_id === (int)$login_user_id)) {
    echo json_encode(["status" => "error", "message" => "自分のタスクを作成する場合は、自分以外の承認者を選択してください"]);
    exit;
}

try {
    $pdo->beginTransaction();

    $sql = "INSERT INTO tasks (organization_id, department_id, assigned_user_id, created_by, title, description, difficulty_level, discomfort_level, estimated_hours, calculated_burden_pts, status, start_date, due_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
    $stmt = $pdo->prepare($sql);

    $inserted_ids = [];
    $self_created_ids = [];

    foreach ($assignee_ids as $uid) {
        $is_self = ((int)$uid === (int)$login_user_id);
        $task_creator_id = $is_self ? $approver_id : (int)$login_user_id;

        $stmt->execute([
            $organization_id,
            $department_id,
            (int)$uid,
            $task_creator_id,
            $title,
            $description,
            $difficulty_level,
            $discomfort_level,
            $estimated_hours,
            $calculated_burden_pts,
            $status,
            $start_date,
            $due_date
        ]);
        $new_id = (int)$pdo->lastInsertId();
        $inserted_ids[] = $new_id;
        if ($is_self) {
            $self_created_ids[] = $new_id;
        }
    }

    $pdo->commit();

    // 新規タスク作成の通知を送信
    foreach ($assignee_ids as $uid) {
        $is_self = ((int)$uid === (int)$login_user_id);
        if ($is_self) {
            addNotification(
                $approver_id,
                'task',
                '個人タスクの承認者に指定されました',
                "個人タスク「{$title}」（期限: {$due_date}）の承認者に指定されました。"
            );
        } else {
            addNotification(
                (int)$uid,
                'task',
                '新しいタスクが依頼されました',
                "新しいタスク「{$title}」（期限: {$due_date} / {$calculated_burden_pts}pt）が割り当てられました。"
            );
        }
    }

    // 自分の個人タスクIDを backend/self_tasks.json に記録（DB変更なし）
    if (!empty($self_created_ids)) {
        $selfFile = __DIR__ . '/self_tasks.json';
        $existingSelf = file_exists($selfFile) ? json_decode(file_get_contents($selfFile), true) : [];
        if (!is_array($existingSelf)) {
            $existingSelf = [];
        }
        $merged = array_values(array_unique(array_merge(array_map('intval', $existingSelf), $self_created_ids)));
        file_put_contents($selfFile, json_encode($merged, JSON_PRETTY_PRINT));
    }

    // 開始日や優先度を backend/reports.json に記録（DB変更なし）
    if (!empty($inserted_ids) && (!empty($start_date) || !empty($input['priority']))) {
        $reportsFile = __DIR__ . '/reports.json';
        $reportsData = file_exists($reportsFile) ? json_decode(file_get_contents($reportsFile), true) : [];
        if (!is_array($reportsData)) {
            $reportsData = [];
        }
        foreach ($inserted_ids as $tid) {
            $key = (string)$tid;
            if (!isset($reportsData[$key]) || !is_array($reportsData[$key])) {
                $reportsData[$key] = [];
            }
            if (!empty($start_date)) {
                $reportsData[$key]['start_date'] = $start_date;
            }
            if (!empty($input['priority'])) {
                $reportsData[$key]['priority'] = $input['priority'];
            }
        }
        file_put_contents($reportsFile, json_encode($reportsData, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    }

    $count = count($inserted_ids);
    $msg = $count > 1
        ? "{$count}名の担当者にタスクを一括登録し、負担ポイントが自動計算されました"
        : "タスクが正常に登録され、負担ポイントが自動計算されました";

    echo json_encode([
        "status" => "success",
        "message" => $msg,
        "id" => $inserted_ids[0] ?? null,
        "ids" => $inserted_ids,
        "calculated_burden_pts" => $calculated_burden_pts
    ]);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    echo json_encode(["status" => "error", "message" => "登録失敗: " . $e->getMessage()]);
}
?>
