<?php

/* ========================================
   Tasfina グループアイコン取得
======================================== */

session_start();

/* ========================================
   アイコン画像保存先
======================================== */

define(
    "CHAT_ICON_DIR",
    "/var/lib/tasfina/chat_icons"
);

/* ========================================
   エラー応答
======================================== */

function iconError($message, $status)
{
    http_response_code($status);

    header(
        "Content-Type: text/plain; charset=utf-8"
    );

    header(
        "Cache-Control: private, no-store"
    );

    header(
        "X-Content-Type-Options: nosniff"
    );

    echo $message;

    exit;
}

/* ========================================
   ログイン確認
======================================== */

$userId = (int)(
    $_SESSION["user_id"] ?? 0
);

session_write_close();

if ($userId <= 0) {

    iconError(
        "ログインしてください。",
        401
    );
}

/* ========================================
   リクエスト確認
======================================== */

if ($_SERVER["REQUEST_METHOD"] !== "GET") {

    iconError(
        "GETでアクセスしてください。",
        405
    );
}

/* ========================================
   チャットID取得
======================================== */

$roomId = filter_var(
    $_GET["room_id"] ?? null,
    FILTER_VALIDATE_INT
);

if (
    !$roomId ||
    $roomId < 1
) {

    iconError(
        "チャットIDが正しくありません。",
        400
    );
}

try {

    require_once __DIR__ . "/db.php";

    $pdo->setAttribute(
        PDO::ATTR_ERRMODE,
        PDO::ERRMODE_EXCEPTION
    );

    /* ========================================
       チャット参加者確認
       アイコン情報取得
    ======================================== */

    $stmt = $pdo->prepare("
        SELECT
            r.id,
            r.type,
            r.icon_type,
            r.icon_image,
            r.icon_mime_type

        FROM chat_rooms r

        INNER JOIN chat_members cm

            ON cm.room_id = r.id

        INNER JOIN users u

            ON u.user_id = cm.user_id

        WHERE r.id = ?

          AND cm.user_id = ?

          AND r.type = 'group'

          AND r.icon_type = 'image'

        LIMIT 1
    ");

    $stmt->execute([
        $roomId,
        $userId
    ]);

    $room = $stmt->fetch(
        PDO::FETCH_ASSOC
    );

    if (!$room) {

        iconError(
            "アイコンが存在しないか、閲覧権限がありません。",
            404
        );
    }

    /* ========================================
       アイコン画像情報確認
    ======================================== */

    if (
        empty($room["icon_image"]) ||
        empty($room["icon_mime_type"])
    ) {

        iconError(
            "アイコン画像が設定されていません。",
            404
        );
    }

    $storedName =
        $room["icon_image"];

    $mimeType =
        $room["icon_mime_type"];

    /* ========================================
       許可する画像形式
    ======================================== */

    $allowedTypes = [
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp"
    ];

    if (
        !isset(
            $allowedTypes[$mimeType]
        )
    ) {

        iconError(
            "対応していない画像形式です。",
            404
        );
    }

    /* ========================================
       保存ファイル名確認
    ======================================== */

    if (
        !preg_match(
            '/^[0-9a-f]{48}\.(jpg|png|webp)$/D',
            $storedName
        )
    ) {

        iconError(
            "アイコン画像が見つかりません。",
            404
        );
    }

    if (
        pathinfo(
            $storedName,
            PATHINFO_EXTENSION
        ) !== $allowedTypes[$mimeType]
    ) {

        iconError(
            "アイコン画像の形式が正しくありません。",
            404
        );
    }

    /* ========================================
       ファイルの存在確認
    ======================================== */

    $basePath = realpath(
        CHAT_ICON_DIR
    );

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

        !is_file($filePath) ||

        !is_readable($filePath)
    ) {

        iconError(
            "保存されたアイコン画像が見つかりません。",
            404
        );
    }

    /* ========================================
       ファイル形式再確認
    ======================================== */

    $finfo = new finfo(
        FILEINFO_MIME_TYPE
    );

    $actualMimeType = $finfo->file(
        $filePath
    );

    if ($actualMimeType !== $mimeType) {

        iconError(
            "画像ファイルの形式が正しくありません。",
            404
        );
    }

    /* ========================================
       画像ファイルを開く
    ======================================== */

    $handle = @fopen(
        $filePath,
        "rb"
    );

    if ($handle === false) {

        iconError(
            "アイコン画像を読み込めません。",
            404
        );
    }

    $fileInfo = fstat($handle);

    if ($fileInfo === false) {

        fclose($handle);

        iconError(
            "アイコン画像を読み込めません。",
            500
        );
    }

    /* ========================================
       画像表示
    ======================================== */

    header(
        "Content-Type: " .
        $mimeType
    );

    header(
        "X-Content-Type-Options: nosniff"
    );

    header(
        "Cache-Control: private, no-store"
    );

    header(
        "Content-Length: " .
        $fileInfo["size"]
    );

    header(
        "Content-Disposition: inline; filename=\"group-icon." .
        $allowedTypes[$mimeType] .
        "\""
    );

    /* ブラウザへ画像を返す */

    fpassthru($handle);

    fclose($handle);

    exit;

} catch (Throwable $e) {

    error_log(
        "Tasfina Chat Icon: " .
        $e->getMessage()
    );

    iconError(
        "アイコン画像の取得中にエラーが発生しました。",
        500
    );
}