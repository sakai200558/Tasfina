<?php

/* ========================================
   Tasfina 通知管理API
   api_notifications.php
======================================== */


/* ========================================
   通知データ保存先
======================================== */

const TASFina_NOTIFICATION_DIR =
    '/var/lib/tasfina/notifications';

const TASFina_NOTIFICATION_FILE =
    TASFina_NOTIFICATION_DIR . '/notifications.json';

const TASFina_NOTIFICATION_LOCK =
    TASFina_NOTIFICATION_DIR . '/notifications.lock';


/* ========================================
   通知データの読み込み

   JSON破損時は空配列にせず、
   エラーとして処理を中断する
======================================== */

function loadNotificationData()
{
    $file = TASFina_NOTIFICATION_FILE;

    if (!is_file($file)) {

        throw new RuntimeException(
            '通知ファイルが存在しません。'
        );
    }

    $json = file_get_contents($file);

    if ($json === false) {

        throw new RuntimeException(
            '通知ファイルを読み込めませんでした。'
        );
    }

    $list = json_decode(
        $json,
        true,
        512,
        JSON_THROW_ON_ERROR
    );

    if (
        !is_array($list) ||
        !array_is_list($list)
    ) {

        throw new RuntimeException(
            '通知データの形式が正しくありません。'
        );
    }

    foreach ($list as $notification) {

        if (
            !is_array($notification) ||
            !isset(
                $notification['id'],
                $notification['user_id']
            )
        ) {

            throw new RuntimeException(
                '通知データに不正な項目があります。'
            );
        }
    }

    return $list;
}


/* ========================================
   通知データの保存

   一時ファイルに書き込んでから
   正式な通知ファイルと置き換える
======================================== */

function saveNotificationData(array $list)
{
    $json = json_encode(
        array_values($list),
        JSON_UNESCAPED_UNICODE |
        JSON_PRETTY_PRINT |
        JSON_THROW_ON_ERROR
    );

    $json .= PHP_EOL;

    $temporaryFile = tempnam(
        TASFina_NOTIFICATION_DIR,
        'notif_tmp_'
    );

    if ($temporaryFile === false) {

        throw new RuntimeException(
            '通知の一時ファイルを作成できませんでした。'
        );
    }

    try {

        $written = file_put_contents(
            $temporaryFile,
            $json
        );

        if (
            $written === false ||
            $written !== strlen($json)
        ) {

            throw new RuntimeException(
                '通知データの保存に失敗しました。'
            );
        }

        if (!chmod($temporaryFile, 0640)) {

            throw new RuntimeException(
                '通知ファイルの権限設定に失敗しました。'
            );
        }

        if (
            !rename(
                $temporaryFile,
                TASFina_NOTIFICATION_FILE
            )
        ) {

            throw new RuntimeException(
                '通知ファイルの更新に失敗しました。'
            );
        }

    } finally {

        if (is_file($temporaryFile)) {

            unlink($temporaryFile);
        }
    }
}


/* ========================================
   ファイルロック付き通知操作

   読み込みから保存までをロックし、
   複数ユーザーによる同時操作に対応
======================================== */

function withNotificationLock(
    callable $callback,
    bool $exclusive = false
) {

    $lockFile = fopen(
        TASFina_NOTIFICATION_LOCK,
        'c'
    );

    if ($lockFile === false) {

        throw new RuntimeException(
            '通知ロックファイルを開けませんでした。'
        );
    }

    $locked = false;

    try {

        $lockType = $exclusive
            ? LOCK_EX
            : LOCK_SH;

        if (!flock($lockFile, $lockType)) {

            throw new RuntimeException(
                '通知ファイルをロックできませんでした。'
            );
        }

        $locked = true;

        $list = loadNotificationData();

        return $callback($list);

    } finally {

        if ($locked) {

            flock(
                $lockFile,
                LOCK_UN
            );
        }

        fclose($lockFile);
    }
}


/* ========================================
   通知追加

   既存のタスクAPI・チャットAPIから
   共通で呼び出す関数
======================================== */

function addNotification(
    $targetUserId,
    $type,
    $title,
    $message
) {

    $targetUserId = (int)$targetUserId;

    if ($targetUserId <= 0) {

        return;
    }

    try {

        withNotificationLock(

            function ($list) use (
                $targetUserId,
                $type,
                $title,
                $message
            ) {

                $list[] = [

                    'id' =>
                        'notif_' .
                        bin2hex(random_bytes(16)),

                    'user_id' =>
                        $targetUserId,

                    'type' =>
                        (string)$type,

                    'title' =>
                        (string)$title,

                    'message' =>
                        (string)$message,

                    'date' =>
                        date('Y-m-d\TH:i:s'),

                    'isRead' =>
                        false
                ];

                saveNotificationData($list);
            },

            true
        );

    } catch (Throwable $e) {

        /*
           通知の保存に失敗しても、
           タスクやチャットの本体処理には
           影響させない
        */

        error_log(
            'Tasfina 通知追加エラー: ' .
            $e->getMessage()
        );
    }
}


/* ========================================
   JSONレスポンス
======================================== */

function notificationResponse(
    $data,
    $status = 200
) {

    http_response_code($status);

    header(
        'Content-Type: application/json; charset=utf-8'
    );

    header(
        'Cache-Control: private, no-store'
    );

    header(
        'X-Content-Type-Options: nosniff'
    );

    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE |
        JSON_INVALID_UTF8_SUBSTITUTE
    );

    exit;
}


/* ========================================
   直接アクセス判定

   他のPHPからrequire_onceされた場合は
   関数の読み込みだけを行う
======================================== */

if (
    realpath($_SERVER['SCRIPT_FILENAME'] ?? '')
    === realpath(__FILE__)
) {

    /* =====================================
       セッション確認
    ===================================== */

    if (session_status() === PHP_SESSION_NONE) {

        session_start();
    }

    $userId = (int)(
        $_SESSION['user_id'] ??
        $_SESSION['id'] ??
        0
    );

    if ($userId <= 0) {

        notificationResponse(
            [
                'status' => 'error',
                'message' => 'ログインが必要です'
            ],
            401
        );
    }

    session_write_close();


    /* =====================================
       リクエストメソッド取得
    ===================================== */

    $method =
        $_SERVER['REQUEST_METHOD'] ?? 'GET';


    try {

        /* =================================
           GET：通知一覧取得
        ================================= */

        if ($method === 'GET') {

            $mine = withNotificationLock(

                function ($all) use ($userId) {

                    return array_values(

                        array_filter(

                            $all,

                            fn($n) =>
                                (int)($n['user_id'] ?? 0)
                                === $userId
                        )
                    );
                }
            );

            notificationResponse($mine);
        }


        /* =================================
           POST：既読・削除操作
        ================================= */

        if ($method === 'POST') {

            /* JSONリクエスト確認 */

            $contentType = strtolower(
                trim(
                    explode(
                        ';',
                        $_SERVER['CONTENT_TYPE'] ?? ''
                    )[0]
                )
            );

            if ($contentType !== 'application/json') {

                notificationResponse(
                    [
                        'status' => 'error',
                        'message' =>
                            'JSON形式で送信してください。'
                    ],
                    415
                );
            }

            try {

                $input = json_decode(
                    file_get_contents('php://input'),
                    true,
                    512,
                    JSON_THROW_ON_ERROR
                );

            } catch (JsonException $e) {

                notificationResponse(
                    [
                        'status' => 'error',
                        'message' =>
                            'リクエストの形式が不正です。'
                    ],
                    400
                );
            }

            if (!is_array($input)) {

                notificationResponse(
                    [
                        'status' => 'error',
                        'message' =>
                            'リクエストの形式が不正です。'
                    ],
                    400
                );
            }

            $action = $input['action'] ?? '';

            $targetId = $input['id'] ?? '';

            if (
                !is_string($action) ||
                !is_string($targetId)
            ) {

                notificationResponse(
                    [
                        'status' => 'error',
                        'message' =>
                            '指定された値が不正です。'
                    ],
                    400
                );
            }


            /* =============================
               操作内容確認
            ============================= */

            $allowedActions = [

                'read',

                'read_all',

                'delete',

                'delete_read'
            ];

            if (
                !in_array(
                    $action,
                    $allowedActions,
                    true
                )
            ) {

                notificationResponse(
                    [
                        'status' => 'error',
                        'message' =>
                            '無効な操作です。'
                    ],
                    400
                );
            }

            if (
                in_array(
                    $action,
                    ['read', 'delete'],
                    true
                ) &&
                $targetId === ''
            ) {

                notificationResponse(
                    [
                        'status' => 'error',
                        'message' =>
                            '通知IDが指定されていません。'
                    ],
                    400
                );
            }


            /* =============================
               通知データ更新
            ============================= */

            withNotificationLock(

                function ($all) use (
                    $userId,
                    $action,
                    $targetId
                ) {

                    switch ($action) {

                        /* =================
                           個別既読
                        ================= */

                        case 'read':

                            foreach ($all as &$n) {

                                if (
                                    (int)($n['user_id'] ?? 0)
                                        === $userId &&
                                    (string)($n['id'] ?? '')
                                        === $targetId
                                ) {

                                    $n['isRead'] = true;
                                }
                            }

                            unset($n);

                            break;


                        /* =================
                           一括既読
                        ================= */

                        case 'read_all':

                            foreach ($all as &$n) {

                                if (
                                    (int)($n['user_id'] ?? 0)
                                    === $userId
                                ) {

                                    $n['isRead'] = true;
                                }
                            }

                            unset($n);

                            break;


                        /* =================
                           個別削除
                        ================= */

                        case 'delete':

                            $all = array_values(

                                array_filter(

                                    $all,

                                    fn($n) => !(

                                        (int)($n['user_id'] ?? 0)
                                            === $userId &&

                                        (string)($n['id'] ?? '')
                                            === $targetId
                                    )
                                )
                            );

                            break;


                        /* =================
                           既読通知の一括削除
                        ================= */

                        case 'delete_read':

                            $all = array_values(

                                array_filter(

                                    $all,

                                    fn($n) => !(

                                        (int)($n['user_id'] ?? 0)
                                            === $userId &&

                                        !empty($n['isRead'])
                                    )
                                )
                            );

                            break;
                    }

                    saveNotificationData($all);
                },

                true
            );


            /* =============================
               操作成功
            ============================= */

            notificationResponse([
                'status' => 'success'
            ]);
        }


        /* =================================
           未対応メソッド
        ================================= */

        header('Allow: GET, POST');

        notificationResponse(
            [
                'status' => 'error',
                'message' =>
                    '許可されていないメソッドです。'
            ],
            405
        );


    } catch (Throwable $e) {

        /* =================================
           エラー処理
        ================================= */

        error_log(
            'Tasfina 通知APIエラー: ' .
            $e->getMessage()
        );

        notificationResponse(
            [
                'status' => 'error',
                'message' =>
                    '通知の処理に失敗しました。'
            ],
            500
        );
    }
}