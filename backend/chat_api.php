<?php

/* ========================================
   Tasfina チャットAPI
   グループアイコン対応版
======================================== */

session_start();

/* 通知機能の読み込み */
require_once __DIR__ . "/api_notifications.php";


header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store");

/* ========================================
   保存先・容量設定
======================================== */

define(
    "CHAT_UPLOAD_DIR",
    "/var/lib/tasfina/chat_uploads"
);

define(
    "CHAT_ICON_DIR",
    "/var/lib/tasfina/chat_icons"
);

define(
    "CHAT_MAX_FILE_SIZE",
    10 * 1024 * 1024
);

define(
    "CHAT_MAX_ICON_SIZE",
    5 * 1024 * 1024
);

define(
    "CHAT_DEFAULT_ICON_COLOR",
    "#5085c5"
);

/* ========================================
   共通関数
======================================== */

function response($data, $status = 200)
{
    http_response_code($status);

    echo json_encode(
        $data,
        JSON_UNESCAPED_UNICODE |
        JSON_INVALID_UTF8_SUBSTITUTE
    );

    exit;
}

function fail($message, $status = 400)
{
    response([
        "success" => false,
        "message" => $message
    ], $status);
}

/* ========================================
   チャット参加者確認
======================================== */
/* ========================================
   チャット通知生成
======================================== */

function sendChatNotifications(
    $pdo,
    $roomId,
    $senderId,
    $senderName,
    $message,
    $fileInfo = null
) {

    /* ========================================
       チャット情報取得
    ======================================== */

    $stmt = $pdo->prepare("
        SELECT
            id,
            name,
            type
        FROM chat_rooms
        WHERE id = ?
        LIMIT 1
    ");

    $stmt->execute([
        $roomId
    ]);

    $room = $stmt->fetch(
        PDO::FETCH_ASSOC
    );

    if (!$room) {
        return;
    }


    /* ========================================
       通知対象者取得

       送信者自身は対象外
    ======================================== */

    $stmt = $pdo->prepare("
        SELECT DISTINCT
            cm.user_id
        FROM chat_members AS cm
        INNER JOIN users AS u
            ON u.user_id = cm.user_id
        WHERE cm.room_id = ?
          AND cm.user_id <> ?
    ");

    $stmt->execute([
        $roomId,
        $senderId
    ]);

    $recipientIds = $stmt->fetchAll(
        PDO::FETCH_COLUMN
    );

    if (empty($recipientIds)) {
        return;
    }


    /* ========================================
       送信者名確認
    ======================================== */

    $senderName = trim(
        (string)$senderName
    );

    if ($senderName === "") {

        $senderName =
            "ユーザー" . $senderId;
    }


    /* ========================================
       メッセージのプレビュー作成
    ======================================== */

    $preview = trim(
        (string)$message
    );

    /* 改行や連続した空白を整理 */

    $preview = preg_replace(
        '/\s+/u',
        ' ',
        $preview
    ) ?? $preview;

    /* 最大100文字 */

    if (mb_strlen($preview) > 100) {

        $preview =
            mb_substr(
                $preview,
                0,
                100
            ) . "…";
    }


    /* ========================================
       添付ファイルの通知文作成
    ======================================== */

    if ($fileInfo !== null) {

        $mimeType =
            $fileInfo["mime_type"] ?? "";

        $fileName =
            $fileInfo["original_name"] ??
            "添付ファイル";

        if (mb_strlen($fileName) > 60) {

            $fileName =
                mb_substr(
                    $fileName,
                    0,
                    60
                ) . "…";
        }

        if (
            strpos(
                $mimeType,
                "image/"
            ) === 0
        ) {

            $attachmentText =
                "画像が送信されました。";

        } else {

            $attachmentText =
                "ファイルが送信されました。"
                . "（" . $fileName . "）";
        }

        if ($preview !== "") {

            $preview .=
                "\n" . $attachmentText;

        } else {

            $preview =
                $attachmentText;
        }
    }


    /* ========================================
       通知タイトル・本文作成
    ======================================== */

    if ($room["type"] === "group") {

        /* グループチャット */

        $roomName = trim(
            (string)($room["name"] ?? "")
        );

        if ($roomName === "") {

            $roomName =
                "グループチャット";
        }

        $title =
            "グループチャットの新着メッセージ";

        $notificationMessage =
            "【" . $roomName . "】\n" .
            $senderName .
            "さんからメッセージが届きました。";

    } else {

        /* 個人チャット */

        $title =
            "新しいチャットメッセージ";

        $notificationMessage =
            $senderName .
            "さんからメッセージが届きました。";
    }

    if ($preview !== "") {

        $notificationMessage .=
            "\n" . $preview;
    }


    /* ========================================
       対象者全員に通知を生成
    ======================================== */

    foreach ($recipientIds as $recipientId) {

        $recipientId = (int)$recipientId;

        if (
            $recipientId <= 0 ||
            $recipientId === (int)$senderId
        ) {
            continue;
        }

        try {

            addNotification(
                $recipientId,
                "chat",
                $title,
                $notificationMessage
            );

        } catch (Throwable $e) {

            error_log(
                "Tasfina Chat Notification: " .
                $e->getMessage()
            );
        }
    }
}

function requireMember($pdo, $roomId, $userId)
{
    $stmt = $pdo->prepare("
        SELECT room_id
        FROM chat_members
        WHERE room_id = ?
          AND user_id = ?
    ");

    $stmt->execute([
        $roomId,
        $userId
    ]);

    if (!$stmt->fetchColumn()) {
        fail(
            "このチャットを利用する権限がありません。",
            403
        );
    }
}

/* ========================================
   チャットID取得
======================================== */

function getRoomId($data)
{
    $roomId = filter_var(
        $data["room_id"] ?? null,
        FILTER_VALIDATE_INT
    );

    if (!$roomId || $roomId < 1) {
        fail("チャットIDが正しくありません。");
    }

    return $roomId;
}

/* ========================================
   ユーザーID一覧取得
======================================== */

function getUserIds($data)
{
    $values = $data["user_ids"] ?? [];

    /*
       FormDataからJSON文字列として
       送信された場合にも対応
    */

    if (is_string($values)) {

        $values = json_decode(
            $values,
            true
        );
    }

    if (!is_array($values)) {
        fail("ユーザーの指定が正しくありません。");
    }

    $ids = [];

    foreach ($values as $value) {

        $id = filter_var(
            $value,
            FILTER_VALIDATE_INT
        );

        if (!$id || $id < 1) {
            fail("ユーザーIDが正しくありません。");
        }

        $ids[] = $id;
    }

    $ids = array_values(
        array_unique($ids)
    );

    if (count($ids) > 100) {
        fail(
            "一度に指定できるユーザーは100人までです。"
        );
    }

    return $ids;
}

/* ========================================
   ユーザー存在確認
======================================== */

function validateUsers($pdo, $userIds)
{
    if (empty($userIds)) {
        fail("ユーザーを選択してください。");
    }

    $placeholders = implode(
        ",",
        array_fill(
            0,
            count($userIds),
            "?"
        )
    );

    $stmt = $pdo->prepare("
        SELECT COUNT(*)
        FROM users
        WHERE user_id IN ($placeholders)
    ");

    $stmt->execute($userIds);

    if (
        (int)$stmt->fetchColumn() !==
        count($userIds)
    ) {
        fail(
            "存在しないユーザーが含まれています。"
        );
    }
}

/* ========================================
   デフォルトアイコン情報
======================================== */

function getDefaultIcon()
{
    return [
        "icon_type" => "default",
        "icon_name" => null,
        "icon_color" => CHAT_DEFAULT_ICON_COLOR,
        "icon_image" => null,
        "icon_mime_type" => null
    ];
}

/* ========================================
   選択可能なBootstrap Icons
======================================== */

function getAllowedIcons()
{
    return [
        "people-fill",
        "person-fill",
        "person-workspace",
        "code-slash",
        "code-square",
        "laptop",
        "pc-display",
        "display",
        "briefcase-fill",
        "building",
        "calendar-event-fill",
        "calendar-check-fill",
        "chat-dots-fill",
        "chat-left-text-fill",
        "star-fill",
        "heart-fill",
        "cup-hot-fill",
        "gear-fill",
        "flag-fill",
        "book-fill",
        "mortarboard-fill",
        "lightbulb-fill",
        "clipboard-check-fill",
        "check-circle-fill",
        "diagram-3-fill",
        "globe",
        "rocket-takeoff-fill",
        "palette-fill",
        "music-note-beamed",
        "camera-fill",
        "image-fill",
        "bell-fill",
        "folder-fill",
        "shield-fill",
        "tools",
        "trophy-fill",
        "house-fill",
        "clock-fill",
        "graph-up",
        "kanban-fill"
    ];
}

/* ========================================
   アイコン名確認
======================================== */

function validateIconName($name)
{
    if (!is_string($name)) {
        fail("アイコン名が正しくありません。");
    }

    $name = trim($name);

    if (
        !in_array(
            $name,
            getAllowedIcons(),
            true
        )
    ) {
        fail(
            "選択できないアイコンが指定されました。"
        );
    }

    return $name;
}

/* ========================================
   アイコン背景色確認
======================================== */

function validateIconColor($color)
{
    if (
        !is_string($color) ||
        !preg_match(
            '/^#[0-9a-fA-F]{6}$/D',
            $color
        )
    ) {
        fail("アイコンの背景色が正しくありません。");
    }

    return strtolower($color);
}

/* ========================================
   アイコン画像が送信されたか確認
======================================== */

function hasIconUpload()
{
    return isset($_FILES["icon_file"]) &&
        (
            $_FILES["icon_file"]["error"] ?? null
        ) !== UPLOAD_ERR_NO_FILE;
}

/* ========================================
   アイコン画像保存
======================================== */

function saveIconImage(&$savedIconPath)
{
    $file = $_FILES["icon_file"] ?? null;

    if (
        !$file ||
        !isset(
            $file["error"],
            $file["size"],
            $file["tmp_name"]
        ) ||
        !is_int($file["error"]) ||
        !is_int($file["size"]) ||
        !is_string($file["tmp_name"])
    ) {
        fail("アイコン画像を選択してください。");
    }

    if ($file["error"] !== UPLOAD_ERR_OK) {
        fail(
            "アイコン画像のアップロードに失敗しました。"
        );
    }

    if (
        $file["size"] <= 0 ||
        $file["size"] > CHAT_MAX_ICON_SIZE
    ) {
        fail(
            "アイコン画像は5MB以内にしてください。"
        );
    }

    if (!is_uploaded_file($file["tmp_name"])) {
        fail("不正な画像ファイルです。");
    }

    /* MIMEタイプ確認 */

    $finfo = new finfo(FILEINFO_MIME_TYPE);

    $mimeType = $finfo->file(
        $file["tmp_name"]
    );

    $allowedTypes = [
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp"
    ];

    if (!isset($allowedTypes[$mimeType])) {
        fail(
            "JPG・PNG・WebP形式の画像を選択してください。"
        );
    }

    /* 実際に画像として認識できるか確認 */

    $imageInfo = @getimagesize(
        $file["tmp_name"]
    );

    if (
        $imageInfo === false ||
        ($imageInfo["mime"] ?? "") !== $mimeType
    ) {
        fail("正しい画像ファイルではありません。");
    }

    /* 極端に大きな画像を制限 */

    if (
        $imageInfo[0] <= 0 ||
        $imageInfo[1] <= 0 ||
        $imageInfo[0] > 4096 ||
        $imageInfo[1] > 4096
    ) {
        fail(
            "画像の縦横サイズは4096px以内にしてください。"
        );
    }

    /* 保存先確認 */

    if (
        !is_dir(CHAT_ICON_DIR) ||
        !is_writable(CHAT_ICON_DIR)
    ) {
        fail(
            "アイコン画像の保存先を利用できません。",
            500
        );
    }

    /* ランダムなファイル名を生成 */

    $extension = $allowedTypes[$mimeType];

    $storedName =
        bin2hex(random_bytes(24)) .
        "." .
        $extension;

    $destination =
        CHAT_ICON_DIR .
        "/" .
        $storedName;

    if (
        !move_uploaded_file(
            $file["tmp_name"],
            $destination
        )
    ) {
        fail(
            "アイコン画像の保存に失敗しました。"
        );
    }

    $savedIconPath = $destination;

    chmod($destination, 0640);

    return [
        "icon_type" => "image",
        "icon_name" => null,
        "icon_color" => CHAT_DEFAULT_ICON_COLOR,
        "icon_image" => $storedName,
        "icon_mime_type" => $mimeType
    ];
}

/* ========================================
   不要なアイコン画像の削除
======================================== */

function deleteIconImage($storedName)
{
    if (
        !is_string($storedName) ||
        $storedName === ""
    ) {
        return;
    }

    /* このAPIが生成したファイル名だけ許可 */

    if (
        !preg_match(
            '/^[0-9a-f]{48}\.(jpg|png|webp)$/D',
            $storedName
        )
    ) {
        return;
    }

    $basePath = realpath(CHAT_ICON_DIR);

    $filePath = realpath(
        CHAT_ICON_DIR .
        "/" .
        $storedName
    );

    if (
        $basePath === false ||
        $filePath === false ||
        strpos(
            $filePath,
            $basePath . DIRECTORY_SEPARATOR
        ) !== 0 ||
        !is_file($filePath)
    ) {
        return;
    }

    if (!@unlink($filePath)) {
        error_log(
            "Tasfina Chat: アイコン画像を削除できません: " .
            $storedName
        );
    }
}

/* ========================================
   アイコン設定取得
======================================== */

function getIconSettings(
    $data,
    $currentIcon,
    &$savedIconPath
) {
    /*
       アイコン情報が送信されなかった場合は
       現在の設定を維持する
    */

    $iconType = $data["icon_type"] ??
        $currentIcon["icon_type"] ??
        "default";

    if (
        !is_string($iconType) ||
        !in_array(
            $iconType,
            ["default", "preset", "image"],
            true
        )
    ) {
        fail("アイコンの種類が正しくありません。");
    }

    if (
        hasIconUpload() &&
        $iconType !== "image"
    ) {
        fail("画像アイコンを選択してください。");
    }

    /* デフォルトアイコン */

    if ($iconType === "default") {

        return getDefaultIcon();
    }

    /* 選択式アイコン */

    if ($iconType === "preset") {

        $iconName = validateIconName(
            $data["icon_name"] ??
            $currentIcon["icon_name"] ??
            "people-fill"
        );

        $iconColor = validateIconColor(
            $data["icon_color"] ??
            $currentIcon["icon_color"] ??
            CHAT_DEFAULT_ICON_COLOR
        );

        return [
            "icon_type" => "preset",
            "icon_name" => $iconName,
            "icon_color" => $iconColor,
            "icon_image" => null,
            "icon_mime_type" => null
        ];
    }

    /* 新しい画像が送信された場合 */

    if (hasIconUpload()) {

        return saveIconImage(
            $savedIconPath
        );
    }

    /* 既存の画像をそのまま使用する場合 */

    if (
        ($currentIcon["icon_type"] ?? "") === "image" &&
        !empty($currentIcon["icon_image"])
    ) {
        return [
            "icon_type" => "image",
            "icon_name" => null,
            "icon_color" => CHAT_DEFAULT_ICON_COLOR,
            "icon_image" => $currentIcon["icon_image"],
            "icon_mime_type" =>
                $currentIcon["icon_mime_type"]
        ];
    }

    fail("アイコン画像を選択してください。");
}

/* ========================================
   ログイン確認
======================================== */

$userId = (int)(
    $_SESSION["user_id"] ?? 0
);

if ($userId <= 0) {
    fail("ログインしてください。", 401);
}

/* ========================================
   CSRF対策
======================================== */

if (empty($_SESSION["chat_csrf_token"])) {

    $_SESSION["chat_csrf_token"] =
        bin2hex(random_bytes(32));
}

$csrfToken = $_SESSION["chat_csrf_token"];

session_write_close();

/* エラー発生時の削除用 */

$savedFilePath = null;
$savedIconPath = null;

try {

    require_once __DIR__ . "/db.php";

    $pdo->setAttribute(
        PDO::ATTR_ERRMODE,
        PDO::ERRMODE_EXCEPTION
    );

    /* ========================================
       ログインユーザー取得
    ======================================== */

    $stmt = $pdo->prepare("
        SELECT
            user_id,
            display_name,
            role_code
        FROM users
        WHERE user_id = ?
    ");

    $stmt->execute([$userId]);

    $currentUser = $stmt->fetch(
        PDO::FETCH_ASSOC
    );

    if (!$currentUser) {
        fail("ユーザーが存在しません。", 401);
    }

    $canSend =
        (string)$currentUser["role_code"] !== "4000";

    /* ========================================
       リクエスト取得
    ======================================== */

    $method = $_SERVER["REQUEST_METHOD"];

    $data = $_GET;

    if ($method === "POST") {

        $contentType =
            $_SERVER["CONTENT_TYPE"] ?? "";

        if (
            strpos(
                $contentType,
                "application/json"
            ) !== false
        ) {

            $data = json_decode(
                file_get_contents("php://input"),
                true
            );

            if (!is_array($data)) {
                fail(
                    "リクエスト形式が正しくありません。"
                );
            }

        } else {

            $data = $_POST;
        }
    }

    $action = $data["action"] ?? "rooms";

    $readActions = [
        "users",
        "rooms",
        "messages",
        "members"
    ];

    $writeActions = [
        "create",
        "send",
        "add_members",
        "update_room"
    ];

    /* ========================================
       リクエスト権限確認
    ======================================== */

    if (
        in_array(
            $action,
            $readActions,
            true
        )
    ) {

        if ($method !== "GET") {
            fail(
                "GETでアクセスしてください。",
                405
            );
        }

    } elseif (
        in_array(
            $action,
            $writeActions,
            true
        )
    ) {

        if ($method !== "POST") {
            fail(
                "POSTでアクセスしてください。",
                405
            );
        }

        if (!$canSend) {
            fail(
                "閲覧専用ユーザーは操作できません。",
                403
            );
        }

        $requestToken =
            $_SERVER["HTTP_X_CSRF_TOKEN"] ?? "";

        if (
            !hash_equals(
                $csrfToken,
                $requestToken
            )
        ) {
            fail(
                "不正なリクエストです。",
                403
            );
        }

    } else {

        fail(
            "存在しない処理です。",
            404
        );
    }

    /* ========================================
       1. 登録済みユーザー一覧
    ======================================== */

    if ($action === "users") {

        $stmt = $pdo->prepare("
            SELECT
                user_id AS id,

                COALESCE(
                    NULLIF(display_name, ''),
                    CONCAT('ユーザー', user_id)
                ) AS name,

                role_code,
                job_title

            FROM users

            WHERE user_id <> ?

            ORDER BY
                display_name,
                user_id
        ");

        $stmt->execute([$userId]);

        response([
            "success" => true,
            "current_user_id" => $userId,
            "current_user_name" =>
                $currentUser["display_name"],
            "can_send" => $canSend,
            "csrf_token" => $csrfToken,
            "users" =>
                $stmt->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }

    /* ========================================
       2. チャット一覧
       アイコン情報を追加
    ======================================== */

    if ($action === "rooms") {

        $stmt = $pdo->prepare("
            SELECT
                r.id,
                r.type,
                r.description,
                r.created_by,
                r.created_at,

                r.icon_type,
                r.icon_name,
                r.icon_color,

                CASE
                    WHEN r.icon_image IS NOT NULL
                    THEN 1
                    ELSE 0
                END AS has_icon_image,

                r.icon_image AS icon_version,

                CASE

                    WHEN r.type = 'direct' THEN

                        COALESCE(
                            (
                                SELECT
                                    NULLIF(
                                        u.display_name,
                                        ''
                                    )

                                FROM chat_members cm

                                INNER JOIN users u
                                    ON u.user_id = cm.user_id

                                WHERE cm.room_id = r.id

                                  AND cm.user_id <> me.user_id

                                LIMIT 1
                            ),

                            '個人チャット'
                        )

                    ELSE r.name

                END AS name,

                (
                    SELECT COUNT(*)

                    FROM chat_members cm

                    WHERE cm.room_id = r.id

                ) AS member_count,

                lm.id AS last_message_id,
                lm.message AS last_message,
                lm.created_at AS last_message_at,
                lu.display_name AS last_sender_name,

                (
                    SELECT COUNT(*)

                    FROM chat_messages m

                    WHERE m.room_id = r.id

                      AND m.id > me.last_read_message_id

                      AND m.sender_id <> me.user_id

                ) AS unread_count

            FROM chat_rooms r

            INNER JOIN chat_members me
                ON me.room_id = r.id

            LEFT JOIN chat_messages lm

                ON lm.id = (

                    SELECT MAX(m.id)

                    FROM chat_messages m

                    WHERE m.room_id = r.id
                )

            LEFT JOIN users lu
                ON lu.user_id = lm.sender_id

            WHERE me.user_id = ?

            ORDER BY

                COALESCE(
                    lm.created_at,
                    r.created_at
                ) DESC,

                r.id DESC
        ");

        $stmt->execute([$userId]);

        $rooms = $stmt->fetchAll(
            PDO::FETCH_ASSOC
        );

        /* アイコン表示用URLを追加 */

        foreach ($rooms as &$room) {

            $room["has_icon_image"] =
                (bool)$room["has_icon_image"];

            $room["icon_url"] = null;

            if (
                $room["type"] === "group" &&
                $room["icon_type"] === "image" &&
                $room["has_icon_image"]
            ) {

                $version = hash(
                    "sha256",
                    $room["icon_version"]
                );

                $room["icon_url"] =
                    "../../backend/chat_icon.php" .
                    "?room_id=" .
                    (int)$room["id"] .
                    "&v=" .
                    $version;
            }

            /*
               保存ファイル名は
               クライアントに返さない
            */

            unset($room["icon_version"]);
        }

        unset($room);

        response([
            "success" => true,
            "current_user_id" => $userId,
            "can_send" => $canSend,
            "csrf_token" => $csrfToken,
            "rooms" => $rooms
        ]);
    }

    /* ========================================
       3. チャット作成
       アイコン設定対応
    ======================================== */

    if ($action === "create") {

        $type = $data["type"] ?? "direct";

        $name = trim(
            (string)($data["name"] ?? "")
        );

        $description = trim(
            (string)($data["description"] ?? "")
        );

        $userIds = getUserIds($data);

        $userIds = array_values(
            array_filter(
                $userIds,
                fn($id) => $id !== $userId
            )
        );

        validateUsers(
            $pdo,
            $userIds
        );

        if (
            !in_array(
                $type,
                ["direct", "group"],
                true
            )
        ) {
            fail(
                "チャット種別が正しくありません。"
            );
        }

        if (mb_strlen($description) > 500) {
            fail(
                "説明は500文字以内で入力してください。"
            );
        }

        $directKey = null;

        $icon = getDefaultIcon();

        /* 個人チャット */

        if ($type === "direct") {

            if (count($userIds) !== 1) {
                fail(
                    "個人チャットは相手を1人選択してください。"
                );
            }

            if (hasIconUpload()) {
                fail(
                    "個人チャットのアイコンは変更できません。"
                );
            }

            $otherId = $userIds[0];

            $directKey =
                min($userId, $otherId) .
                "_" .
                max($userId, $otherId);

            $name = null;

            $description = "個人チャット";

        } else {

            /* グループチャット */

            if (
                $name === "" ||
                mb_strlen($name) > 100
            ) {
                fail(
                    "チャット名は1～100文字で入力してください。"
                );
            }

            /* アイコン情報取得 */

            $icon = getIconSettings(
                $data,
                getDefaultIcon(),
                $savedIconPath
            );
        }

        $pdo->beginTransaction();

        /* チャット作成 */

        $stmt = $pdo->prepare("
            INSERT INTO chat_rooms (

                name,
                type,
                description,

                icon_type,
                icon_name,
                icon_color,
                icon_image,
                icon_mime_type,

                created_by,
                direct_key

            )

            VALUES (
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?
            )

            ON DUPLICATE KEY UPDATE

                id = LAST_INSERT_ID(id)
        ");

        $stmt->execute([
            $name,
            $type,
            $description,

            $icon["icon_type"],
            $icon["icon_name"],
            $icon["icon_color"],
            $icon["icon_image"],
            $icon["icon_mime_type"],

            $userId,
            $directKey
        ]);

        $roomId = (int)$pdo->lastInsertId();

        /* 作成者をメンバーに追加 */

        $userIds[] = $userId;

        $stmt = $pdo->prepare("
            INSERT INTO chat_members (
                room_id,
                user_id
            )

            VALUES (?, ?)

            ON DUPLICATE KEY UPDATE

                joined_at = joined_at
        ");

        foreach ($userIds as $memberId) {

            $stmt->execute([
                $roomId,
                $memberId
            ]);
        }

        $pdo->commit();

        $savedIconPath = null;

        response([
            "success" => true,
            "room_id" => $roomId,
            "message" =>
                "チャットを作成しました。"
        ]);
    }

    /* ========================================
       4. メッセージ取得
    ======================================== */

    if ($action === "messages") {

        $roomId = getRoomId($data);

        requireMember(
            $pdo,
            $roomId,
            $userId
        );

        $afterId = max(
            0,
            (int)($data["after_id"] ?? 0)
        );

        if ($afterId > 0) {

            $stmt = $pdo->prepare("
                SELECT
                    m.id,
                    m.room_id,
                    m.sender_id,
                    m.message,
                    m.created_at,

                    u.display_name AS sender_name

                FROM chat_messages m

                INNER JOIN users u
                    ON u.user_id = m.sender_id

                WHERE m.room_id = ?

                  AND m.id > ?

                ORDER BY m.id ASC

                LIMIT 200
            ");

            $stmt->execute([
                $roomId,
                $afterId
            ]);

        } else {

            $stmt = $pdo->prepare("
                SELECT
                    m.id,
                    m.room_id,
                    m.sender_id,
                    m.message,
                    m.created_at,

                    u.display_name AS sender_name

                FROM chat_messages m

                INNER JOIN users u
                    ON u.user_id = m.sender_id

                WHERE m.room_id = ?

                ORDER BY m.id DESC

                LIMIT 200
            ");

            $stmt->execute([
                $roomId
            ]);
        }

        $messages = $stmt->fetchAll(
            PDO::FETCH_ASSOC
        );

        if ($afterId === 0) {

            $messages = array_reverse(
                $messages
            );
        }

        /* 添付ファイル取得 */

        $attachmentStmt = $pdo->prepare("
            SELECT
                id,
                original_name,
                mime_type,
                file_size

            FROM chat_attachments

            WHERE message_id = ?

            ORDER BY id
        ");

        $lastId = 0;

        foreach ($messages as &$message) {

            $message["mine"] =
                (int)$message["sender_id"] ===
                $userId;

            $attachmentStmt->execute([
                $message["id"]
            ]);

            $message["attachments"] =
                $attachmentStmt->fetchAll(
                    PDO::FETCH_ASSOC
                );

            $lastId = max(
                $lastId,
                (int)$message["id"]
            );
        }

        unset($message);

        /* 未読情報更新 */

        if ($lastId > 0) {

            $stmt = $pdo->prepare("
                UPDATE chat_members

                SET last_read_message_id =
                    GREATEST(
                        last_read_message_id,
                        ?
                    )

                WHERE room_id = ?

                  AND user_id = ?
            ");

            $stmt->execute([
                $lastId,
                $roomId,
                $userId
            ]);
        }

        response([
            "success" => true,
            "room_id" => $roomId,
            "messages" => $messages
        ]);
    }

    /* ========================================
       5. メッセージ送信
    ======================================== */

    if ($action === "send") {

        $roomId = getRoomId($data);

        requireMember(
            $pdo,
            $roomId,
            $userId
        );

        $message = trim(
            (string)($data["message"] ?? "")
        );

        if (mb_strlen($message) > 5000) {
            fail(
                "メッセージは5000文字以内で入力してください。"
            );
        }

        $file = $_FILES["file"] ?? null;

        $hasFile =
            $file !== null &&
            $file["error"] !== UPLOAD_ERR_NO_FILE;

        if (
            $message === "" &&
            !$hasFile
        ) {
            fail(
                "メッセージまたはファイルを指定してください。"
            );
        }

        $fileInfo = null;

        /* ========================================
           添付ファイル確認
        ======================================== */

        if ($hasFile) {

            if (
                $file["error"] !==
                UPLOAD_ERR_OK
            ) {
                fail(
                    "ファイルのアップロードに失敗しました。"
                );
            }

            if (
                $file["size"] <= 0 ||
                $file["size"] > CHAT_MAX_FILE_SIZE
            ) {
                fail(
                    "ファイルは10MB以内にしてください。"
                );
            }

            $originalName = basename(
                str_replace(
                    "\\",
                    "/",
                    $file["name"]
                )
            );

            $extension = strtolower(
                pathinfo(
                    $originalName,
                    PATHINFO_EXTENSION
                )
            );

            $allowedTypes = [

                "jpg" => [
                    "image/jpeg"
                ],

                "jpeg" => [
                    "image/jpeg"
                ],

                "png" => [
                    "image/png"
                ],

                "gif" => [
                    "image/gif"
                ],

                "webp" => [
                    "image/webp"
                ],

                "pdf" => [
                    "application/pdf"
                ],

                "txt" => [
                    "text/plain"
                ],

                "csv" => [
                    "text/plain",
                    "text/csv",
                    "application/csv"
                ],

                "docx" => [
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                ],

                "xlsx" => [
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                ],

                "pptx" => [
                    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
                ],

                "zip" => [
                    "application/zip"
                ]
            ];

            if (
                !isset(
                    $allowedTypes[$extension]
                )
            ) {
                fail(
                    "このファイル形式には対応していません。"
                );
            }

            $finfo = new finfo(
                FILEINFO_MIME_TYPE
            );

            $mimeType = $finfo->file(
                $file["tmp_name"]
            );

            if (
                !in_array(
                    $mimeType,
                    $allowedTypes[$extension],
                    true
                )
            ) {
                fail(
                    "ファイルの形式が正しくありません。"
                );
            }

            if (
                $originalName === "" ||
                mb_strlen($originalName) > 255
            ) {
                fail(
                    "ファイル名が正しくありません。"
                );
            }

            if (
                !is_dir(CHAT_UPLOAD_DIR) ||
                !is_writable(CHAT_UPLOAD_DIR)
            ) {
                fail(
                    "ファイル保存先を利用できません。",
                    500
                );
            }

            $storedName =
                bin2hex(random_bytes(24)) .
                "." .
                $extension;

            $destination =
                CHAT_UPLOAD_DIR .
                "/" .
                $storedName;

            if (
                !move_uploaded_file(
                    $file["tmp_name"],
                    $destination
                )
            ) {
                fail(
                    "ファイルの保存に失敗しました。"
                );
            }

            $savedFilePath = $destination;

            $fileInfo = [
                "original_name" => $originalName,
                "stored_name" => $storedName,
                "mime_type" => $mimeType,
                "file_size" => $file["size"]
            ];
        }

        /* ========================================
           データベースへ保存
        ======================================== */

        $pdo->beginTransaction();

        $stmt = $pdo->prepare("
            INSERT INTO chat_messages (
                room_id,
                sender_id,
                message
            )

            VALUES (?, ?, ?)
        ");

        $stmt->execute([
            $roomId,
            $userId,
            $message
        ]);

        $messageId =
            (int)$pdo->lastInsertId();

        if ($fileInfo !== null) {

            $stmt = $pdo->prepare("
                INSERT INTO chat_attachments (
                    message_id,
                    original_name,
                    stored_name,
                    mime_type,
                    file_size
                )

                VALUES (?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $messageId,
                $fileInfo["original_name"],
                $fileInfo["stored_name"],
                $fileInfo["mime_type"],
                $fileInfo["file_size"]
            ]);
        }

        $stmt = $pdo->prepare("
            UPDATE chat_rooms

            SET updated_at = CURRENT_TIMESTAMP

            WHERE id = ?
        ");

        $stmt->execute([
            $roomId
        ]);

                $pdo->commit();

        $savedFilePath = null;


        /* ========================================
           チャット通知生成

           メッセージ保存成功後に実行
        ======================================== */

        try {

            sendChatNotifications(
                $pdo,
                $roomId,
                $userId,
                $currentUser["display_name"] ?? "",
                $message,
                $fileInfo
            );

        } catch (Throwable $notificationError) {

            /*
               通知生成に失敗しても
               保存済みのメッセージは維持する
            */

            error_log(
                "Tasfina Chat Notification: " .
                $notificationError->getMessage()
            );
        }


        /* ========================================
           送信結果
        ======================================== */

        response([
            "success" => true,
            "message_id" => $messageId,
            "message" =>
                "メッセージを送信しました。"
        ]);
    }

    /* ========================================
       6. チャットメンバー取得
    ======================================== */

    if ($action === "members") {

        $roomId = getRoomId($data);

        requireMember(
            $pdo,
            $roomId,
            $userId
        );

        $stmt = $pdo->prepare("
            SELECT
                u.user_id AS id,
                u.display_name AS name,
                u.role_code,
                u.job_title,
                cm.joined_at

            FROM chat_members cm

            INNER JOIN users u
                ON u.user_id = cm.user_id

            WHERE cm.room_id = ?

            ORDER BY
                cm.joined_at,
                u.user_id
        ");

        $stmt->execute([
            $roomId
        ]);

        response([
            "success" => true,
            "members" =>
                $stmt->fetchAll(
                    PDO::FETCH_ASSOC
                )
        ]);
    }

    /* ========================================
       7. グループメンバー追加
    ======================================== */

    if ($action === "add_members") {

        $roomId = getRoomId($data);

        requireMember(
            $pdo,
            $roomId,
            $userId
        );

        $stmt = $pdo->prepare("
            SELECT
                type,
                created_by

            FROM chat_rooms

            WHERE id = ?
        ");

        $stmt->execute([
            $roomId
        ]);

        $room = $stmt->fetch(
            PDO::FETCH_ASSOC
        );

        if (
            !$room ||
            $room["type"] !== "group"
        ) {
            fail(
                "グループチャットのみ追加できます。"
            );
        }

        if (
            (int)$room["created_by"] !==
            $userId
        ) {
            fail(
                "チャット作成者のみメンバーを追加できます。",
                403
            );
        }

        $userIds = getUserIds($data);

        validateUsers(
            $pdo,
            $userIds
        );

        $pdo->beginTransaction();

        $stmt = $pdo->prepare("
            INSERT INTO chat_members (
                room_id,
                user_id
            )

            VALUES (?, ?)

            ON DUPLICATE KEY UPDATE

                joined_at = joined_at
        ");

        foreach ($userIds as $memberId) {

            $stmt->execute([
                $roomId,
                $memberId
            ]);
        }

        $pdo->commit();

        response([
            "success" => true,
            "message" =>
                "メンバーを追加しました。"
        ]);
    }

    /* ========================================
       8. グループチャット情報更新
       名前・説明・アイコン変更
    ======================================== */

    if ($action === "update_room") {

        $roomId = getRoomId($data);

        requireMember(
            $pdo,
            $roomId,
            $userId
        );

        /* 現在のチャット情報取得 */

        $stmt = $pdo->prepare("
            SELECT
                id,
                type,
                name,
                description,
                created_by,

                icon_type,
                icon_name,
                icon_color,
                icon_image,
                icon_mime_type

            FROM chat_rooms

            WHERE id = ?
        ");

        $stmt->execute([
            $roomId
        ]);

        $room = $stmt->fetch(
            PDO::FETCH_ASSOC
        );

        if (!$room) {
            fail(
                "チャットが存在しません。",
                404
            );
        }

        /* グループチャットのみ編集可能 */

        if ($room["type"] !== "group") {
            fail(
                "グループチャットのみ編集できます。"
            );
        }

        /* 作成者のみ編集可能 */

        if (
            (int)$room["created_by"] !==
            $userId
        ) {
            fail(
                "チャット作成者のみ編集できます。",
                403
            );
        }

        /* 入力形式確認 */

        if (
            !isset(
                $data["name"],
                $data["description"]
            ) ||
            !is_string($data["name"]) ||
            !is_string($data["description"])
        ) {
            fail(
                "入力内容が正しくありません。"
            );
        }

        $name = trim(
            $data["name"]
        );

        $description = trim(
            $data["description"]
        );

        /* グループ名確認 */

        if (
            $name === "" ||
            mb_strlen($name) > 50
        ) {
            fail(
                "グループ名は1～50文字で入力してください。"
            );
        }

        /* 説明確認 */

        if (mb_strlen($description) > 500) {
            fail(
                "説明は500文字以内で入力してください。"
            );
        }

        /* アイコン設定の取得 */

        $icon = getIconSettings(
            $data,
            $room,
            $savedIconPath
        );

        /*
           同時更新による画像の競合を防ぐため
           更新対象の行をロック
        */

        $pdo->beginTransaction();

        $lockStmt = $pdo->prepare("
            SELECT
                icon_type,
                icon_name,
                icon_color,
                icon_image,
                icon_mime_type

            FROM chat_rooms

            WHERE id = ?

              AND type = 'group'

              AND created_by = ?

            FOR UPDATE
        ");

        $lockStmt->execute([
            $roomId,
            $userId
        ]);

        $latestIcon = $lockStmt->fetch(
            PDO::FETCH_ASSOC
        );

        if (!$latestIcon) {

            throw new RuntimeException(
                "チャット情報を更新できません。"
            );
        }

        $oldIconImage =
            $latestIcon["icon_image"] ?? null;

        /*
           アイコンを変更しない場合や
           既存画像を維持する場合は
           最新の設定を使用する
        */

        if (
            !isset($data["icon_type"]) &&
            !hasIconUpload()
        ) {

            $icon = $latestIcon;

        } elseif (
            $icon["icon_type"] === "image" &&
            $savedIconPath === null
        ) {

            if (
                $latestIcon["icon_type"] !== "image" ||
                empty($latestIcon["icon_image"])
            ) {

                $pdo->rollBack();

                fail(
                    "アイコンが変更されています。再読み込みしてください。",
                    409
                );
            }

            $icon = $latestIcon;
        }

        /* ========================================
           チャット情報更新
        ======================================== */

        $stmt = $pdo->prepare("
            UPDATE chat_rooms

            SET
                name = ?,
                description = ?,

                icon_type = ?,
                icon_name = ?,
                icon_color = ?,
                icon_image = ?,
                icon_mime_type = ?,

                updated_at = CURRENT_TIMESTAMP

            WHERE id = ?

              AND type = 'group'

              AND created_by = ?
        ");

        $stmt->execute([
            $name,
            $description,

            $icon["icon_type"],
            $icon["icon_name"],
            $icon["icon_color"],
            $icon["icon_image"],
            $icon["icon_mime_type"],

            $roomId,
            $userId
        ]);

        $pdo->commit();

        /*
           DBへの保存が完了したので
           新しい画像は削除対象から外す
        */

        $savedIconPath = null;

        /* 不要になった旧画像を削除 */

        if (
            !empty($oldIconImage) &&
            $oldIconImage !== $icon["icon_image"]
        ) {

            deleteIconImage(
                $oldIconImage
            );
        }

        /* アイコン表示URL */

        $iconUrl = null;

        if (
            $icon["icon_type"] === "image" &&
            !empty($icon["icon_image"])
        ) {

            $version = hash(
                "sha256",
                $icon["icon_image"]
            );

            $iconUrl =
                "../../backend/chat_icon.php" .
                "?room_id=" .
                $roomId .
                "&v=" .
                $version;
        }

        /* 更新結果 */

        response([
            "success" => true,

            "room_id" => $roomId,
            "name" => $name,
            "description" => $description,

            "icon_type" =>
                $icon["icon_type"],

            "icon_name" =>
                $icon["icon_name"],

            "icon_color" =>
                $icon["icon_color"],

            "has_icon_image" =>
                !empty($icon["icon_image"]),

            "icon_url" => $iconUrl,

            "message" =>
                "チャット情報を更新しました。"
        ]);
    }

} catch (Throwable $e) {

    /* ========================================
       エラー発生時の処理
    ======================================== */

    if (
        isset($pdo) &&
        $pdo instanceof PDO &&
        $pdo->inTransaction()
    ) {

        $pdo->rollBack();
    }

    /* 添付ファイル削除 */

    if (
        $savedFilePath !== null &&
        is_file($savedFilePath)
    ) {

        @unlink($savedFilePath);
    }

    /* アイコン画像削除 */

    if (
        $savedIconPath !== null &&
        is_file($savedIconPath)
    ) {

        @unlink($savedIconPath);
    }

    error_log(
        "Tasfina Chat API: " .
        $e->getMessage()
    );

    fail(
        "チャット処理中にエラーが発生しました。",
        500
    );
}