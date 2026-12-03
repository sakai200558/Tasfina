<?php

/* ========================================
   Tasfina 部門情報取得API
======================================== */

session_start();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');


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
   リクエスト方式確認
======================================== */

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {

    respond(
        false,
        'GETメソッドを使用してください。',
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
   アクション取得
======================================== */

$action = $_GET['action'] ?? 'form_data';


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
        '部門API DB接続エラー: ' .
        $e->getMessage()
    );

    respond(
        false,
        'データベースへの接続に失敗しました。',
        500
    );

}


/* ========================================
   ログインユーザーの確認
======================================== */

try {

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

        respond(
            false,
            'ログイン情報を確認できませんでした。',
            401
        );

    }

    $canCreate =
        (string)$loginUser['role_code'] !== '4000';


    /* =====================================
       アクション別処理
    ===================================== */

    switch ($action) {


        /* =================================
           部門追加画面用データ取得
        ================================= */

        case 'form_data':

            if (!$canCreate) {

                respond(
                    false,
                    '部門を追加する権限がありません。',
                    403
                );

            }


            /* =============================
               全ユーザー取得

               グループID・権限コードによる
               絞り込みは行わない
            ============================= */

            $userSql = "
                SELECT
                    user_id,
                    display_name
                FROM users
                ORDER BY
                    display_name ASC,
                    user_id ASC
            ";

            $userStmt = $pdo->query($userSql);

            $users = $userStmt->fetchAll();

            foreach ($users as &$user) {

                $user['user_id'] =
                    (int)$user['user_id'];

                if (
                    $user['display_name'] === null ||
                    trim($user['display_name']) === ''
                ) {

                    $user['display_name'] =
                        'ユーザー' . $user['user_id'];

                }

            }

            unset($user);


            /* =============================
               上位部門の選択肢取得
            ============================= */

            $departmentSql = "
                SELECT DISTINCT
                    dept_id,
                    dept_name,
                    parent_dept_id
                FROM departments
                WHERE group_id = ?
                  AND dept_name IS NOT NULL
                  AND TRIM(dept_name) <> ''
                ORDER BY
                    dept_name ASC,
                    dept_id ASC
            ";

            $departmentStmt =
                $pdo->prepare($departmentSql);

            $departmentStmt->execute([
                $groupId
            ]);

            $departments =
                $departmentStmt->fetchAll();

            foreach ($departments as &$department) {

                $department['dept_id'] =
                    (int)$department['dept_id'];

                $department['parent_dept_id'] =
                    empty($department['parent_dept_id'])
                    ? null
                    : (int)$department['parent_dept_id'];

            }

            unset($department);


            /* =============================
               取得結果返却
            ============================= */

            respond(
                true,
                '部門追加用データを取得しました。',
                200,
                [
                    'current_user_id' => $sessionUserId,
                    'group_id' => $groupId,
                    'can_create' => $canCreate,
                    'users' => $users,
                    'departments' => $departments
                ]
            );

            break;


        /* =================================
           組織図用データ取得
        ================================= */

        case 'organization':


            /* =============================
               グループ情報取得
            ============================= */

            $groupStmt = $pdo->prepare(
                "SELECT
                    group_id,
                    group_name,
                    owner_id
                 FROM member
                 WHERE group_id = ?
                 LIMIT 1"
            );

            $groupStmt->execute([
                $groupId
            ]);

            $group = $groupStmt->fetch();

            if (!$group) {

                respond(
                    false,
                    'グループ情報が見つかりません。',
                    404
                );

            }


            /* =============================
               部門一覧取得
            ============================= */

            $departmentSql = "
                SELECT DISTINCT
                    d.dept_id,
                    d.group_id,
                    d.dept_name,
                    d.description,
                    d.parent_dept_id,
                    d.leader_id,
                    d.created_at,
                    u.display_name AS leader_name
                FROM departments AS d
                LEFT JOIN users AS u
                    ON d.leader_id = u.user_id
                WHERE d.group_id = ?
                  AND d.dept_name IS NOT NULL
                  AND TRIM(d.dept_name) <> ''
                ORDER BY d.dept_id ASC
            ";

            $departmentStmt =
                $pdo->prepare($departmentSql);

            $departmentStmt->execute([
                $groupId
            ]);

            $departments =
                $departmentStmt->fetchAll();


            /* =============================
               部門メンバー取得
            ============================= */

            $memberSql = "
                SELECT DISTINCT
                    dm.dept_id,
                    u.user_id,
                    u.display_name,
                    u.job_title
                FROM department_members AS dm
                INNER JOIN users AS u
                    ON dm.user_id = u.user_id
                INNER JOIN departments AS d
                    ON dm.dept_id = d.dept_id
                WHERE d.group_id = ?
                  AND d.dept_name IS NOT NULL
                  AND TRIM(d.dept_name) <> ''
                ORDER BY
                    dm.dept_id ASC,
                    u.display_name ASC,
                    u.user_id ASC
            ";

            $memberStmt =
                $pdo->prepare($memberSql);

            $memberStmt->execute([
                $groupId
            ]);

            $members = $memberStmt->fetchAll();


            /* =============================
               部門ごとにメンバーを整理
            ============================= */

            $membersByDepartment = [];

            foreach ($members as $member) {

                $deptId =
                    (int)$member['dept_id'];

                $membersByDepartment[$deptId][] = [
                    'user_id' =>
                        (int)$member['user_id'],

                    'display_name' =>
                        $member['display_name'],

                    'job_title' =>
                        $member['job_title']
                ];

            }


            /* =============================
               部門情報とメンバー情報を統合
            ============================= */

            foreach ($departments as &$department) {

                $deptId =
                    (int)$department['dept_id'];

                $department['dept_id'] = $deptId;

                $department['group_id'] =
                    (int)$department['group_id'];

                $department['parent_dept_id'] =
                    empty($department['parent_dept_id'])
                    ? null
                    : (int)$department['parent_dept_id'];

                $department['leader_id'] =
                    empty($department['leader_id'])
                    ? null
                    : (int)$department['leader_id'];

                $department['members'] =
                    $membersByDepartment[$deptId] ?? [];

                $department['member_count'] =
                    count($department['members']);

            }

            unset($department);


            /* =============================
               取得結果返却
            ============================= */

            respond(
                true,
                '組織図データを取得しました。',
                200,
                [
                    'current_user_id' => $sessionUserId,
                    'group' => $group,
                    'departments' => $departments
                ]
            );

            break;


        /* =================================
           不明なアクション
        ================================= */

        default:

            respond(
                false,
                '指定されたアクションが存在しません。',
                400
            );

    }

} catch (Throwable $e) {

    error_log(
        '部門情報取得エラー: ' .
        $e->getMessage()
    );

    respond(
        false,
        '部門情報の取得に失敗しました。',
        500
    );

}