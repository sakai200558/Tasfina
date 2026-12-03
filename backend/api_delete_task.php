<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
require_once 'db.php';
require_once __DIR__ . '/api_notifications.php';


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
$action = isset($input['action']) ? trim($input['action']) : '';
$loginUserId = (int)$_SESSION['user_id'];

if ($taskId <= 0 || !in_array($action, ['request', 'approve', 'reject'], true)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'message' => '不正なパラメータです']);
    exit;
}

try {
    $stmt = $pdo->prepare('SELECT title, created_by, assigned_user_id, status FROM tasks WHERE id = :id');
    $stmt->execute([':id' => $taskId]);
    $task = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$task) {
        http_response_code(404);
        echo json_encode(['success' => false, 'message' => 'タスクが見つかりません']);
        exit;
    }

    $createdBy = (int)$task['created_by'];
    $assignedUserId = (int)$task['assigned_user_id'];
    $currentStatus = $task['status'];
    $inProgressStatuses = ['in_progress', 'assigned', '未着手', '進行中'];

    $selfFile = __DIR__ . '/self_tasks.json';
    $selfTaskIds = file_exists($selfFile) ? json_decode(file_get_contents($selfFile), true) : [];
    $isSelfCreated = is_array($selfTaskIds) && in_array($taskId, array_map('intval', $selfTaskIds), true);

    // 1. 削除依頼（個人タスクなら作成者本人が即削除、依頼タスクなら依頼者が削除依頼）
    if ($action === 'request') {
        if (!in_array($currentStatus, $inProgressStatuses, true)) {
            http_response_code(400);
            echo json_encode(['success' => false, 'message' => '進行中のタスクのみ削除できます']);
            exit;
        }

        // 個人タスクの場合：担当者（＝作成者本人）だけが即削除可能。承認者は不可。
        if ($isSelfCreated) {
            if ($assignedUserId !== $loginUserId) {
                http_response_code(403);
                echo json_encode(['success' => false, 'message' => '個人タスクは作成者本人のみ削除できます']);
                exit;
            }
            $delStmt = $pdo->prepare('DELETE FROM tasks WHERE id = :id');
            $delStmt->execute([':id' => $taskId]);
            echo json_encode(['success' => true, 'message' => '個人タスクを削除しました']);
            exit;
        }

        // 他人に依頼したタスクの場合：依頼者本人のみ削除依頼可能
        if ($createdBy !== $loginUserId) {
            http_response_code(403);
            echo json_encode(['success' => false, 'message' => '依頼者本人のみ削除依頼ができます']);
            exit;
        }

        if ($assignedUserId === $loginUserId) {
            $delStmt = $pdo->prepare('DELETE FROM tasks WHERE id = :id');
            $delStmt->execute([':id' => $taskId]);
            echo json_encode(['success' => true, 'message' => 'タスクを削除しました']);
            exit;
        }

        $updateStmt = $pdo->prepare("UPDATE tasks SET status = 'delete_pending' WHERE id = :id");
        $updateStmt->execute([':id' => $taskId]);
        addNotification($assignedUserId, 'task', 'タスクの削除依頼が届きました', "タスク「{$task['title']}」の削除依頼が届いています。承認待ちタブから確認してください。");
        echo json_encode(['success' => true, 'message' => '担当者に削除依頼を送信しました']);
        exit;
    }

    // 2. 担当者が削除依頼に「同意」して削除を確定する場合
    if ($action === 'approve') {
        if ($assignedUserId !== $loginUserId || $currentStatus !== 'delete_pending') {
            http_response_code(403);
            echo json_encode(['success' => false, 'message' => '操作権限がありません']);
            exit;
        }
        $delStmt = $pdo->prepare('DELETE FROM tasks WHERE id = :id');
        $delStmt->execute([':id' => $taskId]);
        addNotification($createdBy, 'task', 'タスクの削除依頼が承認されました', "タスク「{$task['title']}」の削除依頼に担当者が同意し、タスクを取り消しました。");
        echo json_encode(['success' => true, 'message' => '削除に同意し、タスクを取り消しました']);
        exit;
    }

    // 3. 担当者が削除依頼を「拒否」して進行中に戻す場合
    if ($action === 'reject') {
        if ($assignedUserId !== $loginUserId || $currentStatus !== 'delete_pending') {
            http_response_code(403);
            echo json_encode(['success' => false, 'message' => '操作権限がありません']);
            exit;
        }
        $revertStmt = $pdo->prepare("UPDATE tasks SET status = 'in_progress' WHERE id = :id");
        $revertStmt->execute([':id' => $taskId]);
        addNotification($createdBy, 'task', 'タスクの削除依頼が拒否されました', "タスク「{$task['title']}」の削除依頼が拒否され、進行中に戻りました。");
        echo json_encode(['success' => true, 'message' => '削除依頼を拒否し、タスクを進行中に戻しました']);
        exit;
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'データベースエラーが発生しました']);
}
