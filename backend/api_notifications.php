<?php
// backend/api_notifications.php

function addNotification($targetUserId, $type, $title, $message) {
    if (empty($targetUserId)) return;
    $file = __DIR__ . '/notifications.json';
    $list = file_exists($file) ? (json_decode(file_get_contents($file), true) ?: []) : [];

    $list[] = [
        'id' => uniqid('notif_', true),
        'user_id' => (int)$targetUserId,
        'type' => $type, // 'task', 'shift', 'leave', 'score', 'chat', 'announcement', 'system'
        'title' => $title,
        'message' => $message,
        'date' => date('Y-m-d\TH:i:s'),
        'isRead' => false
    ];

    file_put_contents($file, json_encode($list, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
}

// 直接APIとしてアクセスされた場合のみJSONレスポンスを返す
if (basename(__FILE__) === basename($_SERVER['SCRIPT_FILENAME'] ?? '')) {
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    header('Content-Type: application/json; charset=utf-8');

    $userId = (int)($_SESSION['user_id'] ?? $_SESSION['id'] ?? 0);
    if ($userId <= 0) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'ログインが必要です']);
        exit;
    }

    $file = __DIR__ . '/notifications.json';
    $all = file_exists($file) ? (json_decode(file_get_contents($file), true) ?: []) : [];
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET') {
        $mine = array_values(array_filter($all, fn($n) => (int)($n['user_id'] ?? 0) === $userId));
        echo json_encode($mine, JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($method === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true) ?: [];
        $action = $input['action'] ?? '';
        $targetId = (string)($input['id'] ?? '');

        if ($action === 'read' && $targetId !== '') {
            foreach ($all as &$n) {
                if ((int)($n['user_id'] ?? 0) === $userId && (string)($n['id'] ?? '') === $targetId) {
                    $n['isRead'] = true;
                }
            }
            unset($n);
        } elseif ($action === 'read_all') {
            foreach ($all as &$n) {
                if ((int)($n['user_id'] ?? 0) === $userId) {
                    $n['isRead'] = true;
                }
            }
            unset($n);
        } elseif ($action === 'delete' && $targetId !== '') {
            $all = array_values(array_filter($all, fn($n) => !((int)($n['user_id'] ?? 0) === $userId && (string)($n['id'] ?? '') === $targetId)));
        } elseif ($action === 'delete_read') {
            $all = array_values(array_filter($all, fn($n) => !((int)($n['user_id'] ?? 0) === $userId && !empty($n['isRead']))));
        }

        file_put_contents($file, json_encode($all, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        echo json_encode(['status' => 'success']);
        exit;
    }
}
