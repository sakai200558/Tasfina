
<?php

/* ========================================
   Tasfina 部門アイコン画像取得
   department_icon.php
======================================== */

/* 余計な出力が画像に混入することを防止 */
ob_start();

ini_set('display_errors', '0');
ini_set('log_errors', '1');

session_start();

require_once __DIR__ .
    '/department_icon_functions.php';

header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');


/* ========================================
   エラーレスポンス
======================================== */

function iconError($status, $message)
{
    http_response_code($status);

    header(
        'Content-Type: text/plain; charset=utf-8'
    );

    echo $message;

    exit;
}


/* ========================================
   リクエスト確認
======================================== */

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {

    header('Allow: GET');

    iconError(
        405,
        'GETメソッドを使用してください。'
    );
}


/* ========================================
   ログイン確認
======================================== */

if (
    empty($_SESSION['user_id']) ||
    empty($_SESSION['group_id'])
) {

    iconError(
        401,
        'ログインしてください。'
    );
}

$userId = (int)$_SESSION['user_id'];

$groupId = (int)$_SESSION['group_id'];

session_write_close();


/* ========================================
   部門ID確認
======================================== */

$deptId = filter_var(
    $_GET['dept_id'] ?? null,
    FILTER_VALIDATE_INT,
    [
        'options' => [
            'min_range' => 1,
            'max_range' => 2147483647
        ]
    ]
);

if ($deptId === false) {

    iconError(
        400,
        '部門IDが正しくありません。'
    );
}


/* ========================================
   データベース接続
======================================== */

$host = 'localhost';

$dbname = 'Tasfina_db';

$username = 'root';

$password = 'password';

$charset = 'utf8mb4';

$dsn =
    "mysql:host=$host;dbname=$dbname;charset=$charset";

$options = [
    PDO::ATTR_ERRMODE =>
        PDO::ERRMODE_EXCEPTION,

    PDO::ATTR_DEFAULT_FETCH_MODE =>
        PDO::FETCH_ASSOC,

    PDO::ATTR_EMULATE_PREPARES =>
        false
];


try {

    $pdo = new PDO(
        $dsn,
        $username,
        $password,
        $options
    );


    /* =====================================
       ログインユーザーの確認
    ===================================== */

    $loginStmt = $pdo->prepare(
        "SELECT u.user_id
         FROM users AS u
         INNER JOIN user_groups AS ug
            ON ug.user_id = u.user_id
         WHERE u.user_id = ?
           AND ug.group_id = ?
         LIMIT 1"
    );

    $loginStmt->execute([
        $userId,
        $groupId
    ]);

    if (!$loginStmt->fetch()) {

        iconError(
            401,
            'ログイン情報が正しくありません。'
        );
    }


    /* =====================================
       部門アイコン取得

       ・自グループの部門
       ・自身が管理者の部門
       ・自身が所属している部門
    ===================================== */

    $stmt = $pdo->prepare(
        "SELECT
            d.dept_id,
            d.icon_type,
            d.icon_image,
            d.icon_mime_type
         FROM departments AS d
         WHERE d.dept_id = ?
           AND d.icon_type = 'image'
           AND d.dept_name IS NOT NULL
           AND TRIM(d.dept_name) <> ''
           AND (
                d.group_id = ?
                OR d.leader_id = ?
                OR EXISTS (
                    SELECT 1
                    FROM department_members AS dm
                    WHERE dm.dept_id = d.dept_id
                      AND dm.user_id = ?
                )
           )
         LIMIT 1"
    );

    $stmt->execute([
        $deptId,
        $groupId,
        $userId,
        $userId
    ]);

    $department = $stmt->fetch();

    if (!$department) {

        iconError(
            404,
            '画像が見つかりません。'
        );
    }


    /* =====================================
       保存ファイル名確認
    ===================================== */

    $filename = $department['icon_image'];

    if (!isValidDepartmentIconFilename($filename)) {

        iconError(
            404,
            '画像が見つかりません。'
        );
    }

    $filePath =
        DEPARTMENT_ICON_DIR .
        '/' .
        $filename;

    if (
        !is_file($filePath) ||
        !is_readable($filePath) ||
        is_link($filePath)
    ) {

        iconError(
            404,
            '画像が見つかりません。'
        );
    }


    /* =====================================
       MIMEタイプ確認
    ===================================== */

    $allowedTypes = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];

    $mimeType = $department['icon_mime_type'];

    $finfo = new finfo(FILEINFO_MIME_TYPE);

    if (
        !in_array(
            $mimeType,
            $allowedTypes,
            true
        ) ||
        $finfo->file($filePath) !== $mimeType
    ) {

        iconError(
            404,
            '画像形式が正しくありません。'
        );
    }


    /* =====================================
       画像出力
    ===================================== */

    $file = fopen($filePath, 'rb');

    $file = fopen($filePath, 'rb');

if ($file === false) {

    iconError(
        404,
        '画像を読み込めませんでした。'
    );
}

/* 画像ファイルのサイズ取得 */

$fileInfo = fstat($file);

/* 余計な出力をすべて削除 */

while (ob_get_level() > 0) {

    ob_end_clean();

}

/* 画像専用レスポンスヘッダー */

header('Content-Type: ' . $mimeType);

header('Content-Disposition: inline');

header('Cache-Control: private, no-store');

header('X-Content-Type-Options: nosniff');

if ($fileInfo !== false) {

    header(
        'Content-Length: ' . $fileInfo['size']
    );

}

/* 画像データのみ出力 */

fpassthru($file);

fclose($file);

exit;

} catch (Throwable $e) {

    error_log(
        '部門アイコン取得エラー: ' .
        $e->getMessage()
    );

    iconError(
        500,
        '画像の取得に失敗しました。'
    );
}
