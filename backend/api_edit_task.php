<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
require_once 'db.php';

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['success' => false, 'message' => 'ログインが必要です']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => '不正なリクエストです']);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
if (!$input) {
    $input = $_POST;
}

$taskId = isset($input['task_id']) ? (int)$input['task_id'] : 0;
$title = isset($input['title']) ? trim($input['title']) : '';
$description = isset($input['description']) ? trim($input['description']) : '';
$newDueDate = isset($input['due_date']) ? trim($input['due_date']) : '';
$loginUserId = (int)$_SESSION['user_id'];

if ($taskId <= 0 || $title === '' || $newDueDate === '') {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => 'タスク名と期限は必須です']);
    exit;
}

try {
    $stmt = $pdo->prepare('SELECT assigned_user_id, created_by, status, due_date FROM tasks WHERE id = :id');
    $stmt->execute([':id' => $taskId]);
    $task = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$task) {
        http_response_code(404);
        echo json_encode(['success' => false, 'message' => 'タスクが見つかりません']);
        exit;
    }

    $selfFile = __DIR__ . '/self_tasks.json';
    $selfTaskIds = file_exists($selfFile) ? json_decode(file_get_contents($selfFile), true) : [];
    $isSelfCreated = is_array($selfTaskIds) && in_array($taskId, array_map('intval', $selfTaskIds), true);

    // 実際の作成者（個人タスクなら担当者本人、依頼タスクなら created_by）をチェック
    $actualOwnerId = $isSelfCreated ? (int)$task['assigned_user_id'] : (int)$task['created_by'];

    if ($actualOwnerId !== $loginUserId) {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => '作成者本人のみ編集できます']);
        exit;
    }

    $editableStatuses = ['in_progress', 'assigned', '未着手', '進行中'];
    if (!in_array($task['status'], $editableStatuses, true)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => '進行中のタスクのみ編集できます']);
        exit;
    }

    if (strtotime($newDueDate) < strtotime($task['due_date'])) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => '期限を元の設定日より前に縮めることはできません']);
        exit;
    }

    $updateStmt = $pdo->prepare('
        UPDATE tasks
        SET title = :title,
            description = :description,
            due_date = :due_date
        WHERE id = :id
    ');
    $updateStmt->execute([
        ':title' => $title,
        ':description' => $description,
        ':due_date' => $newDueDate,
        ':id' => $taskId
    ]);

    echo json_encode(['success' => true, 'message' => 'タスク内容を更新しました']);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'データベースエラーが発生しました']);
}
