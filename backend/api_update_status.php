<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
require_once 'db.php';
require_once __DIR__ . '/api_notifications.php';

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'success' => false, 'message' => 'ログインが必要です']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'success' => false, 'message' => '不正なリクエストです']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
if (!$input) {
    $input = $_POST;
}

$taskId = isset($input['id']) ? (int)$input['id'] : (isset($input['task_id']) ? (int)$input['task_id'] : 0);
$status = isset($input['status']) ? trim($input['status']) : '';
$report = isset($input['report']) ? trim($input['report']) : '';
$reason = isset($input['reason']) ? trim($input['reason']) : '';
$loginUserId = (int)$_SESSION['user_id'];

if ($taskId <= 0 || $status === '') {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'success' => false, 'message' => 'パラメータが不足しています']);
    exit;
}

try {
    $pdo->beginTransaction();

    $stmt = $pdo->prepare('SELECT * FROM tasks WHERE id = :id FOR UPDATE');
    $stmt->execute([':id' => $taskId]);
    $task = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$task) {
        $pdo->rollBack();
        http_response_code(404);
        echo json_encode(['status' => 'error', 'success' => false, 'message' => 'タスクが見つかりません']);
        exit;
    }

    $assignedUserId = (int)$task['assigned_user_id'];
    $createdBy = (int)$task['created_by'];
    $currentStatus = $task['status'];
    $inProgressStatuses = ['in_progress', 'assigned', '未着手', '進行中'];

    // 1. 完了申請（担当者 → pending ＆ エビデンス・報告メモ保存）
    if ($status === 'pending') {
        if ($assignedUserId !== $loginUserId) {
            $pdo->rollBack();
            http_response_code(403);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '担当者本人のみ完了申請できます']);
            exit;
        }

        $evidencePath = '';
        if (isset($_FILES['evidence']) && $_FILES['evidence']['error'] === UPLOAD_ERR_OK) {
            $uploadDir = __DIR__ . '/uploads/';
            if (!is_dir($uploadDir)) {
                mkdir($uploadDir, 0777, true);
            }
            $ext = pathinfo($_FILES['evidence']['name'], PATHINFO_EXTENSION);
            $fileName = 'evidence_' . $taskId . '_' . time() . ($ext ? '.' . $ext : '');
            if (move_uploaded_file($_FILES['evidence']['tmp_name'], $uploadDir . $fileName)) {
                $evidencePath = 'uploads/' . $fileName;
            }
        }

        $reportsFile = __DIR__ . '/reports.json';
        $reportsData = file_exists($reportsFile) ? json_decode(file_get_contents($reportsFile), true) : [];
        if (!is_array($reportsData)) {
            $reportsData = [];
        }
        $reportsData[(string)$taskId] = [
            'report' => $report,
            'evidence' => $evidencePath,
            'submitted_at' => date('Y-m-d H:i:s')
        ];
        file_put_contents($reportsFile, json_encode($reportsData, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

        $upd = $pdo->prepare("UPDATE tasks SET status = 'pending' WHERE id = :id");
        $upd->execute([':id' => $taskId]);

        $pdo->commit();
        addNotification($createdBy, 'task', 'タスクの完了申請が届きました', "タスク「{$task['title']}」の完了申請が届いています。");
        echo json_encode(['status' => 'success', 'success' => true, 'message' => '完了申請を送信しました']);
        exit;
    }

    // 2. タスク辞退申請（担当者 → 理由付きで decline_pending へ）
    if ($status === 'decline_pending' || $status === 'declined') {
        if ($assignedUserId !== $loginUserId) {
            $pdo->rollBack();
            http_response_code(403);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '担当者本人のみ辞退申請できます']);
            exit;
        }
        if (!in_array($currentStatus, $inProgressStatuses, true)) {
            $pdo->rollBack();
            http_response_code(400);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '進行中のタスクのみ辞退申請できます']);
            exit;
        }
        if ($reason === '') {
            $pdo->rollBack();
            http_response_code(400);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '辞退理由を入力してください']);
            exit;
        }

        $upd = $pdo->prepare("UPDATE tasks SET status = 'decline_pending', hours_change_reason = :reason WHERE id = :id");
        $upd->execute([
            ':reason' => '【辞退理由】' . $reason,
            ':id' => $taskId
        ]);

        $pdo->commit();
        addNotification($createdBy, 'task', 'タスクの辞退申請が届きました', "タスク「{$task['title']}」の辞退申請が届いています。（理由: {$reason}）");
        echo json_encode(['status' => 'success', 'success' => true, 'message' => '依頼者に辞退申請を送信しました']);
        exit;
    }

    // 2.5 辞退の承認（依頼者 → 辞退申請を受け入れて declined 確定）
    if ($status === 'approve_decline') {
        if ($createdBy !== $loginUserId) {
            $pdo->rollBack();
            http_response_code(403);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '依頼者本人のみ辞退を承認できます']);
            exit;
        }
        if ($currentStatus !== 'decline_pending') {
            $pdo->rollBack();
            http_response_code(400);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '辞退申請中のタスクではありません']);
            exit;
        }

        $upd = $pdo->prepare("UPDATE tasks SET status = 'declined' WHERE id = :id");
        $upd->execute([':id' => $taskId]);

        $pdo->commit();
         addNotification($assignedUserId, 'task', 'タスクの辞退が承認されました', "タスク「{$task['title']}」の辞退申請が承認されました。");
        echo json_encode(['status' => 'success', 'success' => true, 'message' => '辞退を承認しました']);
        exit;
    }

    // 3. 工数・条件変更の承認（承認者 → 変更内容を反映して in_progress に戻す）
    if ($status === 'approve_hours') {
        if ($createdBy !== $loginUserId) {
            $pdo->rollBack();
            http_response_code(403);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '承認者本人のみ承認できます']);
            exit;
        }
        $newHours = !empty($task['requested_hours']) ? (float)$task['requested_hours'] : (float)$task['estimated_hours'];
        $diff = (int)$task['difficulty_level'];
        $disc = (int)$task['discomfort_level'];
        $dueDate = $task['due_date'];

        // hours_change_reason 内の【変更希望: ...】から全項目を読み取る
        $reasonStr = (string)($task['hours_change_reason'] ?? '');
        if (preg_match('/難易度:\s*Lv\.(\d+)/u', $reasonStr, $m)) {
            $diff = (int)$m[1];
        }
        if (preg_match('/不快度:\s*Lv\.(\d+)/u', $reasonStr, $m)) {
            $disc = (int)$m[1];
        }
        if (preg_match('/期限:\s*(\d{4}-\d{2}-\d{2})/u', $reasonStr, $m)) {
            $dueDate = $m[1];
        }

        // ★ 優先度・開始日を reports.json に保存（DB変更なしで保持するため）
        $priorityVal = null;
        $startDateVal = null;
        if (preg_match('/優先度:\s*(高|中|低)/u', $reasonStr, $m)) {
            $pMap = ['高' => 'high', '中' => 'medium', '低' => 'low'];
            $priorityVal = $pMap[$m[1]] ?? 'medium';
        }
        if (preg_match('/開始日:\s*(\d{4}-\d{2}-\d{2}|未設定)/u', $reasonStr, $m)) {
            $startDateVal = ($m[1] === '未設定') ? '' : $m[1];
        }
        if ($priorityVal !== null || $startDateVal !== null) {
            $reportFile = __DIR__ . '/reports.json';
            $allReports = file_exists($reportFile) ? (json_decode(file_get_contents($reportFile), true) ?: []) : [];
            $tidKey = (string)$taskId;
            if (!isset($allReports[$tidKey])) $allReports[$tidKey] = [];
            if ($priorityVal !== null) $allReports[$tidKey]['priority'] = $priorityVal;
            if ($startDateVal !== null) $allReports[$tidKey]['start_date'] = $startDateVal;
            file_put_contents($reportFile, json_encode($allReports, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        }

        $newPts = (int)round($newHours * 10 * (1 + ($diff - 1) * 0.25 + ($disc - 1) * 0.25));

        $upd = $pdo->prepare("
            UPDATE tasks
            SET status = 'in_progress',
                estimated_hours = :hours,
                difficulty_level = :diff,
                discomfort_level = :disc,
                due_date = :due,
                calculated_burden_pts = :pts,
                requested_hours = NULL,
                hours_change_reason = NULL
            WHERE id = :id
        ");
        $upd->execute([
            ':hours' => $newHours,
            ':diff' => $diff,
            ':disc' => $disc,
            ':due' => $dueDate,
            ':pts' => $newPts,
            ':id' => $taskId
        ]);

        $pdo->commit();
        addNotification($assignedUserId, 'task', '条件・工数変更が承認されました', "タスク「{$task['title']}」の変更申請が承認されました。");
        echo json_encode(['status' => 'success', 'success' => true, 'message' => '変更申請を承認し、タスク内容を更新しました']);
        exit;
    }

    // 4. 完了承認（承認者 → completed ＆ ポイント付与）
    if ($status === 'completed') {
        if ($createdBy !== $loginUserId) {
            $pdo->rollBack();
            http_response_code(403);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '承認者本人のみ承認できます']);
            exit;
        }

        $pts = (int)$task['calculated_burden_pts'];
        $upd = $pdo->prepare("UPDATE tasks SET status = 'completed' WHERE id = :id");
        $upd->execute([':id' => $taskId]);

        $chkCol = $pdo->query("SHOW COLUMNS FROM users LIKE 'total_points'")->fetch();
        if ($chkCol) {
            $ptUpd = $pdo->prepare("UPDATE users SET total_points = COALESCE(total_points, 0) + :pts WHERE user_id = :uid");
            $ptUpd->execute([':pts' => $pts, ':uid' => $assignedUserId]);
        }

        $pdo->commit();
        addNotification(
            $assignedUserId,
            'task',
            "タスクが承認され、{$pts}pt が付与されました",
            "タスク「{$task['title']}」の完了が承認され、{$pts}pt を獲得しました。マイページやランキングから現在のスコアを確認できます。"
        );
        echo json_encode(['status' => 'success', 'success' => true, 'message' => 'タスクを承認し、ポイントを付与しました']);
        exit;
    }

    // 5. 差し戻し（完了申請・工数変更申請・辞退申請の却下 → in_progress へ戻す）
    if ($status === 'reject_complete' || $status === 'in_progress' || $status === 'assigned') {
        if ($createdBy !== $loginUserId) {
            $pdo->rollBack();
            http_response_code(403);
            echo json_encode(['status' => 'error', 'success' => false, 'message' => '承認者本人のみ差し戻しできます']);
            exit;
        }

        $updSql = $reason !== ''
            ? "UPDATE tasks SET status = 'in_progress', requested_hours = NULL, hours_change_reason = :reason WHERE id = :id"
            : "UPDATE tasks SET status = 'in_progress', requested_hours = NULL WHERE id = :id";

        $upd = $pdo->prepare($updSql);
        $params = [':id' => $taskId];
        if ($reason !== '') {
            $params[':reason'] = '【差し戻し】' . $reason;
        }
        $upd->execute($params);

        $pdo->commit();
        addNotification($assignedUserId, 'task', '申請が差し戻されました', "タスク「{$task['title']}」の申請が差し戻されました。");
        echo json_encode(['status' => 'success', 'success' => true, 'message' => 'タスクを差し戻しました']);
        exit;
    }

    $pdo->rollBack();
    http_response_code(400);
    echo json_encode(['status' => 'error', 'success' => false, 'message' => '未対応のステータスです']);
} catch (Exception $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code(500);
    echo json_encode(['status' => 'error', 'success' => false, 'message' => 'データベースエラーが発生しました']);
}
