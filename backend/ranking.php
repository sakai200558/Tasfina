<?php

session_start();

header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store");

function sendResponse($status, $data)
{
    http_response_code($status);

    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE |
        JSON_INVALID_UTF8_SUBSTITUTE
    );

    exit;
}

if ($_SERVER["REQUEST_METHOD"] !== "GET") {
    sendResponse(405, [
        "success" => false,
        "message" => "GETでアクセスしてください。"
    ]);
}

if (!isset($_SESSION["user_id"])) {
    sendResponse(401, [
        "success" => false,
        "message" => "ログインが必要です。"
    ]);
}

try {

    $dbFile = __DIR__ . "/db.php";
    if (file_exists($dbFile)) {
        require_once $dbFile;
    }

    if (!isset($pdo) || !($pdo instanceof PDO)) {
        $host = "localhost";
        $dbname = "Tasfina_db";
        $username = "root";
        $password = "password";
        $charset = "utf8mb4";

        $dsn = "mysql:host=$host;dbname=$dbname;charset=$charset";
        $pdo = new PDO($dsn, $username, $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false
        ]);
    }

    // 1. 有効メンバー全員のシフト分・繁忙日分・完了タスク分を取得
    $sql = "
        SELECT DISTINCT
            u.user_id,
            u.display_name,
            COALESCE((
                SELECT SUM(
                    CASE
                        WHEN COALESCE(ws.shift_pt, 0) > 0 THEN ws.shift_pt
                        ELSE GREATEST(COALESCE(ws.total_score, 0) - COALESCE(ws.task_pt, 0) - COALESCE(ws.busy_day_pt, 0), 0)
                    END
                )
                FROM workload_scores AS ws
                WHERE ws.user_id = u.user_id
            ), 0) AS shift_score,
            COALESCE((
                SELECT SUM(COALESCE(ws.busy_day_pt, 0))
                FROM workload_scores AS ws
                WHERE ws.user_id = u.user_id
            ), 0) AS busy_score,
            COALESCE((
                SELECT SUM(t.calculated_burden_pts)
                FROM tasks AS t
                WHERE t.assigned_user_id = u.user_id
                  AND t.status = 'completed'
            ), 0) AS task_score
        FROM users AS u
        INNER JOIN user_groups AS ug
            ON ug.user_id = u.user_id
        WHERE u.display_name IS NOT NULL
          AND TRIM(u.display_name) <> ''
        ORDER BY u.user_id ASC
    ";
    $rows = $pdo->query($sql)->fetchAll();

    // 2. 承認済みシフト実績（回数・時間・繁忙日・区分別内訳）を取得
    $shiftStatsByUser = [];
    try {
        $sStmt = $pdo->query("
            SELECT
                user_id,
                COALESCE(status_type, status) AS stype,
                start_time,
                end_time,
                busy_day_flag,
                COALESCE(bonus_pt, 0) AS bonus_pt
            FROM shifts
            WHERE approval_status = '承認済み'
        ");
        foreach ($sStmt->fetchAll() as $s) {
            $uid = (int)$s["user_id"];
            if (!isset($shiftStatsByUser[$uid])) {
                $shiftStatsByUser[$uid] = [
                    "shift_count" => 0,
                    "busy_count" => 0,
                    "work_hours" => 0.0,
                    "busy_bonus" => 0.0,
                    "types" => []
                ];
            }
            $shiftStatsByUser[$uid]["shift_count"] += 1;
            if (!empty($s["busy_day_flag"])) {
                $shiftStatsByUser[$uid]["busy_count"] += 1;
                $shiftStatsByUser[$uid]["busy_bonus"] += (float)$s["bonus_pt"];
            }
            if (!empty($s["start_time"]) && !empty($s["end_time"])) {
                $t1 = strtotime("1970-01-01 " . $s["start_time"]);
                $t2 = strtotime("1970-01-01 " . $s["end_time"]);
                if ($t2 > $t1) {
                    $shiftStatsByUser[$uid]["work_hours"] += ($t2 - $t1) / 3600.0;
                }
            }
            $typeLabel = $s["stype"] ?: "勤務";
            $shiftStatsByUser[$uid]["types"][$typeLabel] =
                ($shiftStatsByUser[$uid]["types"][$typeLabel] ?? 0) + 1;
        }
    } catch (Exception $e) {
        // シフト表がない場合はスキップ
    }

    // 3. 完了タスク一覧を取得してユーザーごとにまとめる
    $taskStmt = $pdo->query("
        SELECT *
        FROM tasks
        WHERE status = 'completed'
        ORDER BY id DESC
    ");
    $tasksByUser = [];
    foreach ($taskStmt->fetchAll() as $t) {
        $uid = (int)($t["assigned_user_id"] ?? 0);
        if ($uid <= 0) continue;
        if (!isset($tasksByUser[$uid])) {
            $tasksByUser[$uid] = [];
        }

        $hours = (float)($t["estimated_hours"] ?? 0);
        $diff = (float)($t["difficulty_level"] ?? 0);
        $disc = (float)($t["discomfort_level"] ?? 0);
        $busy = !empty($t["is_busy_day"]);
        $pts = (float)($t["calculated_burden_pts"] ?? 0);

        $formula = sprintf(
            "%.1fh×10 + 難易度%.0f×5 + 不快度%.0f×8%s",
            $hours,
            $diff,
            $disc,
            $busy ? " (繁忙×1.3)" : ""
        );

        $tasksByUser[$uid][] = [
            "name" => $t["title"] ?? "無題タスク",
            "hours" => $hours,
            "formula" => $formula,
            "points" => $pts
        ];
    }

    $users = [];
    foreach ($rows as $row) {
        $uid = (int)$row["user_id"];
        $shiftScore = (float)$row["shift_score"];
        $sStat = $shiftStatsByUser[$uid] ?? [
            "shift_count" => 0,
            "busy_count" => 0,
            "work_hours" => 0.0,
            "busy_bonus" => 0.0,
            "types" => []
        ];
        $busyScore = (float)$row["busy_score"] + (float)$sStat["busy_bonus"];
        $taskScore = (float)$row["task_score"];
        $userTasks = $tasksByUser[$uid] ?? [];

        $typeParts = [];
        foreach ($sStat["types"] as $k => $v) {
            $typeParts[] = "{$k} {$v}回";
        }

        $users[] = [
            "rank" => 0,
            "user_id" => $uid,
            "display_name" => $row["display_name"],
            "shift_score" => $shiftScore,
            "busy_score" => $busyScore,
            "task_score" => $taskScore,
            "total_score" => $shiftScore + $busyScore + $taskScore,
            "shift_count" => $sStat["shift_count"],
            "busy_count" => $sStat["busy_count"],
            "work_hours" => round($sStat["work_hours"], 1),
            "shift_types" => $sStat["types"],
            "shift_summary_text" => implode(" / ", $typeParts),
            "task_count" => count($userTasks),
            "tasks" => $userTasks
        ];
    }

    // 合計点数の高い順に並び替えて順位を付与
    usort($users, function ($a, $b) {
        if ($b["total_score"] !== $a["total_score"]) {
            return $b["total_score"] <=> $a["total_score"];
        }
        return $a["user_id"] <=> $b["user_id"];
    });

    foreach ($users as $index => &$u) {
        $u["rank"] = $index + 1;
    }
    unset($u);

    sendResponse(200, [
        "success" => true,
        "users" => $users
    ]);

} catch (PDOException $e) {
    error_log("ランキングDBエラー: " . $e->getMessage());
    sendResponse(500, [
        "success" => false,
        "message" => "ランキングの取得に失敗しました。"
    ]);
} catch (Throwable $e) {
    error_log("ランキングエラー: " . $e->getMessage());
    sendResponse(500, [
        "success" => false,
        "message" => "サーバーエラーが発生しました。"
    ]);
}
