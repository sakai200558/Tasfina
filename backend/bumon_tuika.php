<?php

/* ========================================
   Tasfina 部門追加API
======================================== */

session_start();

header('Content-Type: application/json; charset=utf-8');


/* ========================================
   データベース接続設定
======================================== */

$host = 'localhost';
$dbname = 'Tasfina_db';
$username = 'root';
$password = 'password';
$charset = 'utf8mb4';

$dsn = "mysql:host=$host;dbname=$dbname;charset=$charset";

$options = [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false
];


/* ========================================
   JSONレスポンス
======================================== */

function respond($success, $message, $status = 200, $data = [])
{
    http_response_code($status);

    echo json_encode(
        array_merge([
            'success' => $success,
            'message' => $message
        ], $data),
        JSON_UNESCAPED_UNICODE
    );

    exit;
}


/* ========================================
   IDの検証
======================================== */

function parseId($value)
{
    if (!is_int($value) && !is_string($value)) {
        return null;
    }

    $id = filter_var(
        $value,
        FILTER_VALIDATE_INT,
        [
            'options' => [
                'min_range' => 1,
                'max_range' => 2147483647
            ]
        ]
    );

    return $id === false ? null : $id;
}


/* ========================================
   リクエスト方式確認
======================================== */

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {

    respond(
        false,
        'POSTメソッドを使用してください。',
        405
    );

}


/* ========================================
   ログイン確認
======================================== */

if (
    empty($_SESSION['user_id']) ||
    empty($_SESSION['group_id'])
) {

    respond(
        false,
        'ログインしてください。',
        401
    );

}

$sessionUserId = (int)$_SESSION['user_id'];
$groupId = (int)$_SESSION['group_id'];


/* ========================================
   JSONデータ取得
======================================== */

$contentType = $_SERVER['CONTENT_TYPE'] ?? '';

if (stripos($contentType, 'application/json') !== 0) {

    respond(
        false,
        'JSON形式で送信してください。',
        415
    );

}

$input = json_decode(
    file_get_contents('php://input'),
    true
);

if (
    json_last_error() !== JSON_ERROR_NONE ||
    !is_array($input)
) {

    respond(
        false,
        '不正なJSONデータです。',
        400
    );

}


/* ========================================
   入力データ取得
======================================== */

if (
    !is_string($input['name'] ?? null) ||
    !is_string($input['description'] ?? '')
) {

    respond(
        false,
        '入力データが不正です。',
        422
    );

}

$name = trim($input['name']);

$description = trim(
    $input['description'] ?? ''
);

$parentDepartment =
    $input['parentDepartment'] ?? null;

$manager =
    $input['manager'] ?? null;

$members =
    $input['members'] ?? [];


/* ========================================
   部門名の入力チェック
======================================== */

if ($name === '') {

    respond(
        false,
        '部門名を入力してください。',
        422
    );

}

if (mb_strlen($name, 'UTF-8') > 50) {

    respond(
        false,
        '部門名は50文字以内で入力してください。',
        422
    );

}


/* ========================================
   説明の入力チェック
======================================== */

if (mb_strlen($description, 'UTF-8') > 300) {

    respond(
        false,
        '部門の説明は300文字以内で入力してください。',
        422
    );

}


/* ========================================
   上位部門IDの変換
======================================== */

$parentDeptId = null;

if (
    $parentDepartment !== null &&
    $parentDepartment !== '' &&
    $parentDepartment !== 'root'
) {

    $parentDeptId = parseId($parentDepartment);

    if ($parentDeptId === null) {

        respond(
            false,
            '上位部門IDが不正です。',
            422
        );

    }

}


/* ========================================
   管理者IDの変換
======================================== */

$leaderId = null;

if (
    $manager !== null &&
    $manager !== ''
) {

    $leaderId = parseId($manager);

    if ($leaderId === null) {

        respond(
            false,
            '管理者IDが不正です。',
            422
        );

    }

}


/* ========================================
   メンバーIDの変換
======================================== */

if (!is_array($members)) {

    respond(
        false,
        'メンバー情報が不正です。',
        422
    );

}

$memberIds = [];

foreach ($members as $member) {

    $memberId = parseId($member);

    if ($memberId === null) {

        respond(
            false,
            'メンバーIDが不正です。',
            422
        );

    }

    $memberIds[] = $memberId;

}


/* ========================================
   管理者も部門メンバーに追加
======================================== */

if ($leaderId !== null) {

    $memberIds[] = $leaderId;

}

// 重複を削除
$memberIds = array_values(
    array_unique($memberIds)
);


/* ========================================
   データベース接続
======================================== */

try {

    $pdo = new PDO(
        $dsn,
        $username,
        $password,
        $options
    );

} catch (PDOException $e) {

    error_log(
        '部門追加 DB接続エラー: ' .
        $e->getMessage()
    );

    respond(
        false,
        'データベースへの接続に失敗しました。',
        500
    );

}


/* ========================================
   部門登録処理
======================================== */

try {

    $pdo->beginTransaction();


    /* =====================================
       ログインユーザーの存在確認
    ===================================== */

    $loginStmt = $pdo->prepare(
        "SELECT
            u.user_id,
            u.role_code
         FROM users AS u
         INNER JOIN user_groups AS ug
            ON u.user_id = ug.user_id
         WHERE u.user_id = ?
           AND ug.group_id = ?
         LIMIT 1"
    );

    $loginStmt->execute([
        $sessionUserId,
        $groupId
    ]);

    $loginUser = $loginStmt->fetch();

    if (!$loginUser) {

        $pdo->rollBack();

        respond(
            false,
            'ログイン情報を確認できませんでした。',
            401
        );

    }


    /* =====================================
       閲覧専用ユーザーの登録制限
    ===================================== */

    if ((string)$loginUser['role_code'] === '4000') {

        $pdo->rollBack();

        respond(
            false,
            '部門を追加する権限がありません。',
            403
        );

    }


    /* =====================================
       上位部門の存在確認
    ===================================== */

    if ($parentDeptId !== null) {

        $parentStmt = $pdo->prepare(
            "SELECT dept_id
             FROM departments
             WHERE dept_id = ?
               AND group_id = ?
               AND dept_name IS NOT NULL
               AND TRIM(dept_name) <> ''
             LIMIT 1"
        );

        $parentStmt->execute([
            $parentDeptId,
            $groupId
        ]);

        if (!$parentStmt->fetch()) {

            $pdo->rollBack();

            respond(
                false,
                '指定された上位部門が存在しません。',
                422
            );

        }

    }


    /* =====================================
       管理者・メンバーの存在確認

       グループID・権限コードによる
       選択制限は行わない
    ===================================== */

    $userStmt = $pdo->prepare(
        "SELECT user_id
         FROM users
         WHERE user_id = ?
         LIMIT 1"
    );

    foreach ($memberIds as $memberId) {

        $userStmt->execute([
            $memberId
        ]);

        if (!$userStmt->fetch()) {

            $pdo->rollBack();

            respond(
                false,
                '存在しないユーザーが選択されています。',
                422
            );

        }

    }


    /* =====================================
       部門情報を登録
    ===================================== */

    $departmentSql = "
        INSERT INTO departments (
            group_id,
            dept_name,
            description,
            parent_dept_id,
            leader_id,
            user_id,
            created_at
        ) VALUES (
            :group_id,
            :dept_name,
            :description,
            :parent_dept_id,
            :leader_id,
            NULL,
            NOW()
        )
    ";

    $departmentStmt =
        $pdo->prepare($departmentSql);

    $departmentStmt->execute([
        ':group_id' => $groupId,
        ':dept_name' => $name,
        ':description' => $description,
        ':parent_dept_id' => $parentDeptId,
        ':leader_id' => $leaderId
    ]);


    /* =====================================
       作成された部門IDを取得
    ===================================== */

    $deptId = (int)$pdo->lastInsertId();


    /* =====================================
       部門メンバーを登録
    ===================================== */

    $memberSql = "
        INSERT INTO department_members (
            user_id,
            dept_id,
            joined_at
        ) VALUES (
            :user_id,
            :dept_id,
            NOW()
        )
    ";

    $memberStmt = $pdo->prepare($memberSql);

    foreach ($memberIds as $memberId) {

        $memberStmt->execute([
            ':user_id' => $memberId,
            ':dept_id' => $deptId
        ]);

    }


    /* =====================================
       登録確定
    ===================================== */

    $pdo->commit();


    /* =====================================
       登録成功レスポンス
    ===================================== */

    respond(
        true,
        '部門を正常に登録しました。',
        200,
        [
            'dept_id' => $deptId,
            'dept_name' => $name,
            'group_id' => $groupId,
            'parent_dept_id' => $parentDeptId,
            'leader_id' => $leaderId,
            'member_count' => count($memberIds)
        ]
    );

} catch (Throwable $e) {


    /* =====================================
       登録失敗時の取り消し
    ===================================== */

    if ($pdo->inTransaction()) {

        $pdo->rollBack();

    }

    error_log(
        '部門追加エラー: ' .
        $e->getMessage()
    );

    respond(
        false,
        '部門の登録に失敗しました。',
        500
    );

}