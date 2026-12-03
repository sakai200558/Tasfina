<?php
header("Content-Type: application/json; charset=utf-8");

try {
    require_once __DIR__ . '/db.php';

    $selfFile = __DIR__ . '/self_tasks.json';
    $selfTaskIds = file_exists($selfFile) ? json_decode(file_get_contents($selfFile), true) : [];
    if (!is_array($selfTaskIds)) {
        $selfTaskIds = [];
    }
    $selfTaskIds = array_map('intval', $selfTaskIds);

    $reportsFile = __DIR__ . '/reports.json';
    $reportsData = file_exists($reportsFile) ? json_decode(file_get_contents($reportsFile), true) : [];
    if (!is_array($reportsData)) {
        $reportsData = [];
    }

    $sql = "SELECT tasks.*, 
                   u_assigned.display_name AS user_name,
                   u_created.display_name AS creator_name
            FROM tasks 
            LEFT JOIN users AS u_assigned ON tasks.assigned_user_id = u_assigned.user_id 
            LEFT JOIN users AS u_created ON tasks.created_by = u_created.user_id 
            ORDER BY tasks.due_date ASC";

    $stmt = $pdo->query($sql);
    $rawTasks = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $tasks = [];
    foreach ($rawTasks as $row) {
        $tid = (int)$row['id'];
        $rep = $reportsData[(string)$tid] ?? [];
        $evidence = $rep['evidence'] ?? $rep['evidence_path'] ?? $rep['file'] ?? ($row['evidence'] ?? '未提出');
        if ($evidence === '') {
            $evidence = '未提出';
        }
        $reportText = $rep['report'] ?? $rep['comment'] ?? ($row['report'] ?? '');

        $tasks[] = [
            "id" => $row['id'],
            "title" => $row['title'] ?? '',
            "description" => $row['description'] ?? '',
            "assigned_user_id" => $row['assigned_user_id'],
            "created_by" => $row['created_by'],
            "is_self_created" => in_array($tid, $selfTaskIds, true),
            "user_name" => $row['user_name'] ?? null,
            "creator_name" => $row['creator_name'] ?? '不明',
            "due_date" => $row['due_date'] ?? '',
            "status" => $row['status'] ?? '未着手',
            "estimated_hours" => $row['estimated_hours'] ?? 0,
            "difficulty_level" => $row['difficulty_level'] ?? 3,
            "discomfort_level" => $row['discomfort_level'] ?? 3,
            "calculated_burden_pts" => $row['calculated_burden_pts'] ?? 0,
            "work_type" => $row['work_type'] ?? '-',
            "evidence" => $evidence,
            "report" => $reportText,
            "requested_hours" => $row['requested_hours'] ?? null,
            "hours_change_reason" => $row['hours_change_reason'] ?? '',
            "priority" => $rep['priority'] ?? ($row['priority'] ?? 'medium'),
            "start_date" => $rep['start_date'] ?? ($row['start_date'] ?? '')
        ];


    }

    echo json_encode($tasks, JSON_UNESCAPED_UNICODE);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        "status" => "error",
        "message" => $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}
?>
