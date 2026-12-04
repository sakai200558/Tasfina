<?php

/* ========================================
   Tasfina 部門情報取得・管理API
   department_api.php
======================================== */

session_start();

require_once __DIR__ . '/department_icon_functions.php';

header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');


/* ========================================
   データベース接続設定
======================================== */

$dsn = 'mysql:host=localhost;dbname=Tasfina_db;charset=utf8mb4';

$username = 'root';
$password = 'password';

$options = [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false
];


/* ========================================
   JSONレスポンス
======================================== */

function respond(
    $success,
    $message,
    $status = 200,
    $data = []
) {
    http_response_code($status);

    echo json_encode(
        array_merge(
            $data,
            [
                'success' => $success,
                'message' => $message
            ]
        ),
        JSON_UNESCAPED_UNICODE |
        JSON_INVALID_UTF8_SUBSTITUTE
    );

    exit;
}


/* ========================================
   ID検証
======================================== */

function validId($value)
{
    if (!is_int($value) && !is_string($value)) {
        return false;
    }

    return filter_var(
        $value,
        FILTER_VALIDATE_INT,
        [
            'options' => [
                'min_range' => 1
            ]
        ]
    ) !== false;
}


/* ========================================
   部門編集権限

   ・閲覧専用ユーザーは編集不可
   ・自グループの全社管理者は編集可能
   ・部門管理者は編集可能
   ・一般の所属メンバーは閲覧のみ
======================================== */

function canManageDepartment(
    array $department,
    $userId,
    $roleCode,
    $groupId
) {
    if ((string)$roleCode === '4000') {
        return false;
    }

    if ((int)$department['leader_id'] === (int)$userId) {
        return true;
    }

    return
        (string)$roleCode === '1000' &&
        (int)$department['group_id'] === (int)$groupId;
}


/* ========================================
   部門取得
======================================== */

function getDepartment($pdo, $deptId, $lock = false)
{
    $sql = "
        SELECT
            dept_id,
            group_id,
            dept_name,
            description,
            parent_dept_id,
            leader_id,
            created_at,
            icon_type,
            icon_name,
            icon_color,
            icon_image,
            icon_mime_type
        FROM departments
        WHERE dept_id = ?
          AND dept_name IS NOT NULL
          AND TRIM(dept_name) <> ''
    ";

    if ($lock) {
        $sql .= ' FOR UPDATE';
    }

    $stmt = $pdo->prepare($sql);

    $stmt->execute([$deptId]);

    return $stmt->fetch();
}


/* ========================================
   全ユーザー取得
======================================== */

function getAllUsers($pdo)
{
    $stmt = $pdo->query(
        "SELECT
            user_id,
            display_name,
            job_title,
            role_code
         FROM users
         ORDER BY display_name ASC, user_id ASC"
    );

    $users = $stmt->fetchAll();

    foreach ($users as &$user) {

        $user['user_id'] =
            (int)$user['user_id'];

        if (empty($user['display_name'])) {

            $user['display_name'] =
                'ユーザー' . $user['user_id'];

        }
    }

    unset($user);

    return $users;
}


/* ========================================
   グループ情報取得
======================================== */

function getGroup($pdo, $groupId)
{
    $stmt = $pdo->prepare(
        "SELECT
            m.group_id,
            m.group_name,
            m.owner_id,
            u.display_name AS owner_name
         FROM member AS m
         LEFT JOIN users AS u
            ON m.owner_id = u.user_id
         WHERE m.group_id = ?
         LIMIT 1"
    );

    $stmt->execute([$groupId]);

    $group = $stmt->fetch();

    if (!$group) {
        return null;
    }

    $group['group_id'] =
        (int)$group['group_id'];

    $group['owner_id'] =
        $group['owner_id'] === null
        ? null
        : (int)$group['owner_id'];

    return $group;
}


/* ========================================
   ユーザー存在確認
======================================== */

function userExists($pdo, $userId)
{
    $stmt = $pdo->prepare(
        "SELECT user_id
         FROM users
         WHERE user_id = ?
         LIMIT 1"
    );

    $stmt->execute([$userId]);

    return $stmt->fetchColumn() !== false;
}


/* ========================================
   部門メンバー存在確認
======================================== */

function isDepartmentMember(
    $pdo,
    $deptId,
    $userId
) {
    $stmt = $pdo->prepare(
        "SELECT 1
         FROM department_members
         WHERE dept_id = ?
           AND user_id = ?
         LIMIT 1"
    );

    $stmt->execute([
        $deptId,
        $userId
    ]);

    return $stmt->fetchColumn() !== false;
}


/* ========================================
   部門メンバー追加
======================================== */

function addDepartmentMember(
    $pdo,
    $deptId,
    $userId
) {
    if (
        isDepartmentMember(
            $pdo,
            $deptId,
            $userId
        )
    ) {
        return false;
    }

    $stmt = $pdo->prepare(
        "INSERT INTO department_members (
            dept_id,
            user_id,
            joined_at
         ) VALUES (?, ?, NOW())"
    );

    $stmt->execute([
        $deptId,
        $userId
    ]);

    return true;
}


/* ========================================
   ログイン確認
======================================== */

if (
    !validId($_SESSION['user_id'] ?? null) ||
    !validId($_SESSION['group_id'] ?? null)
) {
    respond(
        false,
        'ログインしてください。',
        401
    );
}

$sessionUserId =
    (int)$_SESSION['user_id'];

$groupId =
    (int)$_SESSION['group_id'];


/* ========================================
   CSRFトークン
======================================== */

if (empty($_SESSION['department_csrf_token'])) {

    $_SESSION['department_csrf_token'] =
        bin2hex(random_bytes(32));

}

$csrfToken =
    $_SESSION['department_csrf_token'];


/* ========================================
   リクエスト取得
======================================== */

$method =
    $_SERVER['REQUEST_METHOD'] ?? 'GET';

$data = [];

if ($method === 'GET') {

    $action =
        $_GET['action'] ?? 'organization';

} elseif ($method === 'POST') {

    $contentType =
        $_SERVER['CONTENT_TYPE'] ?? '';

    /* 画像アップロード対応 */

    if (
        stripos(
            $contentType,
            'multipart/form-data'
        ) === 0
    ) {

        $data = $_POST;

    } else {

        $raw = file_get_contents('php://input');

        $data = json_decode($raw, true);

        if (!is_array($data)) {

            respond(
                false,
                '送信データが正しくありません。',
                400
            );

        }
    }

    $action =
        $data['action'] ??
        $_GET['action'] ??
        '';

    /* CSRF検証 */

    $requestToken =
        $_SERVER['HTTP_X_CSRF_TOKEN'] ??
        $data['csrf_token'] ??
        '';

    if (
        !is_string($requestToken) ||
        !hash_equals(
            $csrfToken,
            $requestToken
        )
    ) {
        respond(
            false,
            '不正なリクエストです。画面を再読み込みしてください。',
            403
        );
    }

} else {

    respond(
        false,
        '許可されていない通信方法です。',
        405
    );

}


/* ========================================
   アクション検証
======================================== */

$getActions = [
    'form_data',
    'organization'
];

$postActions = [
    'update_department',
    'update_icon',
    'change_leader',
    'add_members',
    'remove_member'
];

if (
    $method === 'GET' &&
    !in_array($action, $getActions, true)
) {
    respond(
        false,
        '不正なアクションです。',
        400
    );
}

if (
    $method === 'POST' &&
    !in_array($action, $postActions, true)
) {
    respond(
        false,
        '不正なアクションです。',
        400
    );
}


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
   アップロード画像管理
======================================== */

$newIconImage = null;
$oldIconImage = null;


/* ========================================
   メイン処理
======================================== */

try {

    /* ====================================
       ログインユーザー取得
    ==================================== */

    $loginStmt = $pdo->prepare(
        "SELECT
            u.user_id,
            u.display_name,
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

    $roleCode =
        (string)$loginUser['role_code'];

    $canCreate =
        $roleCode !== '4000';


    /* ====================================
       アクション別処理
    ==================================== */

    switch ($action) {


        /* =================================
           部門追加用データ取得
        ================================= */

        case 'form_data':

            if (!$canCreate) {

                respond(
                    false,
                    '操作する権限がありません。',
                    403
                );

            }

            $users = getAllUsers($pdo);

            $stmt = $pdo->prepare(
                "SELECT DISTINCT
                    dept_id,
                    dept_name,
                    parent_dept_id
                 FROM departments
                 WHERE group_id = ?
                   AND dept_name IS NOT NULL
                   AND TRIM(dept_name) <> ''
                 ORDER BY dept_name ASC, dept_id ASC"
            );

            $stmt->execute([$groupId]);

            $departments = $stmt->fetchAll();

            foreach ($departments as &$department) {

                $department['dept_id'] =
                    (int)$department['dept_id'];

                $department['parent_dept_id'] =
                    empty($department['parent_dept_id'])
                    ? null
                    : (int)$department['parent_dept_id'];

            }

            unset($department);

            respond(
                true,
                '部門追加用データを取得しました。',
                200,
                [
                    'current_user_id' => $sessionUserId,
                    'group_id' => $groupId,
                    'role_code' => $roleCode,
                    'can_create' => $canCreate,
                    'csrf_token' => $csrfToken,
                    'users' => $users,
                    'departments' => $departments
                ]
            );

            break;


        /* =================================
           組織図取得
        ================================= */

        case 'organization':

            /* 自グループ情報 */

            $group = getGroup(
                $pdo,
                $groupId
            );

            if (!$group) {

                respond(
                    false,
                    'グループ情報が見つかりません。',
                    404
                );

            }


            /* =============================
               部門一覧取得

               閲覧可能条件
               1. 自グループ
               2. 自分が部門管理者
               3. 自分が所属メンバー
            ============================= */

            $departmentStmt = $pdo->prepare(
                "SELECT DISTINCT
                    d.dept_id,
                    d.group_id,
                    d.dept_name,
                    d.description,
                    d.parent_dept_id,
                    d.leader_id,
                    d.created_at,

                    d.icon_type,
                    d.icon_name,
                    d.icon_color,
                    d.icon_image,
                    d.icon_mime_type,

                    u.display_name AS leader_name,
                    u.job_title AS leader_job_title,
                    g.group_name

                 FROM departments AS d

                 LEFT JOIN users AS u
                    ON d.leader_id = u.user_id

                 LEFT JOIN member AS g
                    ON d.group_id = g.group_id

                 WHERE (
                    d.group_id = ?

                    OR d.leader_id = ?

                    OR EXISTS (
                        SELECT 1
                        FROM department_members AS own_dm
                        WHERE own_dm.dept_id = d.dept_id
                          AND own_dm.user_id = ?
                    )
                 )

                 AND d.dept_name IS NOT NULL
                 AND TRIM(d.dept_name) <> ''

                 ORDER BY
                    d.group_id ASC,
                    d.dept_id ASC"
            );

            $departmentStmt->execute([
                $groupId,
                $sessionUserId,
                $sessionUserId
            ]);

            $departments =
                $departmentStmt->fetchAll();


            /* =============================
               表示対象グループ取得
            ============================= */

            $groups = [$group];

            $visibleGroupIds = array_unique(
                array_map(
                    'intval',
                    array_column(
                        $departments,
                        'group_id'
                    )
                )
            );

            foreach ($visibleGroupIds as $visibleGroupId) {

                if ($visibleGroupId === $groupId) {
                    continue;
                }

                $extraGroup = getGroup(
                    $pdo,
                    $visibleGroupId
                );

                if ($extraGroup) {

                    $groups[] = $extraGroup;

                }
            }


            /* =============================
               部門メンバー取得

               所属部門の全メンバーを取得
            ============================= */

            $memberStmt = $pdo->prepare(
                "SELECT DISTINCT
                    dm.dept_id,
                    u.user_id,
                    u.display_name,
                    u.job_title,
                    u.role_code,
                    dm.joined_at

                 FROM department_members AS dm

                 INNER JOIN users AS u
                    ON dm.user_id = u.user_id

                 INNER JOIN departments AS d
                    ON dm.dept_id = d.dept_id

                 WHERE (
                    d.group_id = ?

                    OR d.leader_id = ?

                    OR EXISTS (
                        SELECT 1
                        FROM department_members AS own_dm
                        WHERE own_dm.dept_id = d.dept_id
                          AND own_dm.user_id = ?
                    )
                 )

                 AND d.dept_name IS NOT NULL
                 AND TRIM(d.dept_name) <> ''

                 ORDER BY
                    dm.dept_id ASC,
                    u.display_name ASC,
                    u.user_id ASC"
            );

            $memberStmt->execute([
                $groupId,
                $sessionUserId,
                $sessionUserId
            ]);

            $members =
                $memberStmt->fetchAll();


            /* =============================
               部門ごとにメンバーを整理
            ============================= */

            $membersByDepartment = [];

            foreach ($members as $member) {

                $deptId =
                    (int)$member['dept_id'];

                $userId =
                    (int)$member['user_id'];

                $member['dept_id'] = $deptId;

                $member['user_id'] = $userId;

                if (empty($member['display_name'])) {

                    $member['display_name'] =
                        'ユーザー' . $userId;

                }

                $membersByDepartment[$deptId][$userId] =
                    $member;

            }


            /* =============================
               部門情報整形
            ============================= */

            foreach ($departments as &$department) {

                $deptId =
                    (int)$department['dept_id'];

                $department['dept_id'] =
                    $deptId;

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

                $department['description'] =
                    $department['description'] ?? '';

                $department['members'] =
                    array_values(
                        $membersByDepartment[$deptId] ?? []
                    );


                /* 管理者情報の補完 */

                $leaderId =
                    $department['leader_id'];

                if (
                    $leaderId !== null &&
                    !isset(
                        $membersByDepartment[$deptId][$leaderId]
                    )
                ) {

                    $department['members'][] = [
                        'dept_id' => $deptId,
                        'user_id' => $leaderId,
                        'display_name' =>
                            $department['leader_name']
                            ?? 'ユーザー' . $leaderId,
                        'job_title' =>
                            $department['leader_job_title']
                            ?? '',
                        'joined_at' => null
                    ];

                }


                /* 所属メンバー判定 */

                $department['is_member'] =
                    $leaderId === $sessionUserId ||
                    isset(
                        $membersByDepartment[$deptId][$sessionUserId]
                    );


                /* 閲覧権限 */

                $department['can_view'] = true;


                /* 編集権限 */

                $department['can_manage'] =
                    canManageDepartment(
                        $department,
                        $sessionUserId,
                        $roleCode,
                        $groupId
                    );

                $department['can_edit'] =
                    $department['can_manage'];


                /* メンバー情報整形 */

                foreach ($department['members'] as &$member) {

                    $member['is_leader'] =
                        (int)$member['user_id'] === $leaderId;

                    $member['is_manager'] =
                        $member['is_leader'];

                    $member['can_remove'] =
                        $department['can_manage'] &&
                        !$member['is_leader'];

                }

                unset($member);


                /* メンバー人数 */

                $department['member_count'] =
                    count($department['members']);


                /* アイコン情報 */

                $department = array_merge(
                    $department,
                    getDepartmentPublicIcon($department)
                );


                /* 内部保存情報を非公開にする */

                unset(
                    $department['icon_image'],
                    $department['icon_mime_type']
                );

            }

            unset($department);


            /* =============================
               結果返却
            ============================= */

            respond(
                true,
                '組織図を取得しました。',
                200,
                [
                    'current_user_id' => $sessionUserId,
                    'group_id' => $groupId,
                    'role_code' => $roleCode,
                    'current_user_role_code' => $roleCode,
                    'can_create' => $canCreate,
                    'csrf_token' => $csrfToken,
                    'group' => $group,
                    'groups' => $groups,
                    'departments' => $departments
                ]
            );

            break;


        /* =================================
           部門管理系処理
        ================================= */

        case 'update_department':
        case 'update_icon':
        case 'change_leader':
        case 'add_members':
        case 'remove_member':

            /* 部門ID確認 */

            if (!validId($data['dept_id'] ?? null)) {

                respond(
                    false,
                    '部門IDが正しくありません。',
                    400
                );

            }

            $deptId = (int)$data['dept_id'];


            /* トランザクション開始 */

            $pdo->beginTransaction();

            $department = getDepartment(
                $pdo,
                $deptId,
                true
            );

            if (!$department) {

                $pdo->rollBack();

                respond(
                    false,
                    '部門が見つかりません。',
                    404
                );

            }


            /* =============================
               編集権限確認
            ============================= */

            if (
                !canManageDepartment(
                    $department,
                    $sessionUserId,
                    $roleCode,
                    $groupId
                )
            ) {

                $pdo->rollBack();

                respond(
                    false,
                    'この部門を編集する権限がありません。',
                    403
                );

            }

            $result = [
                'dept_id' => $deptId
            ];

            $message = '部門情報を更新しました。';


            /* =============================
               部門情報編集
            ============================= */

            if ($action === 'update_department') {

                $name =
                    $data['dept_name'] ??
                    $data['name'] ??
                    '';

                $description =
                    $data['description'] ?? '';

                if (
                    !is_string($name) ||
                    !is_string($description)
                ) {
                    throw new InvalidArgumentException(
                        '入力内容が正しくありません。'
                    );
                }

                $name = trim($name);

                $description = trim($description);

                if (
                    mb_strlen($name) < 1 ||
                    mb_strlen($name) > 50
                ) {
                    throw new InvalidArgumentException(
                        '部門名は1～50文字で入力してください。'
                    );
                }

                if (mb_strlen($description) > 300) {

                    throw new InvalidArgumentException(
                        '説明は300文字以内で入力してください。'
                    );

                }

                $stmt = $pdo->prepare(
                    "UPDATE departments
                     SET
                        dept_name = ?,
                        description = ?
                     WHERE dept_id = ?"
                );

                $stmt->execute([
                    $name,
                    $description,
                    $deptId
                ]);

                $result['dept_name'] = $name;

                $result['description'] = $description;

                $message =
                    '部門情報を更新しました。';

            }


            /* =============================
               部門アイコン変更
            ============================= */

            elseif ($action === 'update_icon') {

                $oldIconImage =
                    $department['icon_image'] ?? null;

                $iconData = prepareDepartmentIcon(
                    $data,
                    $_FILES,
                    $department
                );

                if (
                    !empty($iconData['icon_image']) &&
                    $iconData['icon_image'] !== $oldIconImage
                ) {

                    $newIconImage =
                        $iconData['icon_image'];

                }

                $stmt = $pdo->prepare(
                    "UPDATE departments
                     SET
                        icon_type = ?,
                        icon_name = ?,
                        icon_color = ?,
                        icon_image = ?,
                        icon_mime_type = ?
                     WHERE dept_id = ?"
                );

                $stmt->execute([
                    $iconData['icon_type'],
                    $iconData['icon_name'],
                    $iconData['icon_color'],
                    $iconData['icon_image'],
                    $iconData['icon_mime_type'],
                    $deptId
                ]);

                $publicIcon =
                    getDepartmentPublicIcon(
                        array_merge(
                            $iconData,
                            [
                                'dept_id' => $deptId
                            ]
                        )
                    );

                $result = array_merge(
                    $result,
                    $publicIcon
                );

                $message =
                    '部門アイコンを変更しました。';

            }


            /* =============================
               管理者変更
            ============================= */

            elseif ($action === 'change_leader') {

                if (!validId($data['leader_id'] ?? null)) {

                    throw new InvalidArgumentException(
                        '管理者を選択してください。'
                    );

                }

                $leaderId =
                    (int)$data['leader_id'];

                if (!userExists($pdo, $leaderId)) {

                    throw new InvalidArgumentException(
                        '指定されたユーザーが存在しません。'
                    );

                }

                /* 新管理者を所属メンバーに追加 */

                addDepartmentMember(
                    $pdo,
                    $deptId,
                    $leaderId
                );

                /* 旧管理者も所属メンバーとして維持 */

                $previousLeaderId =
                    $department['leader_id'] ?? null;

                if (
                    validId($previousLeaderId) &&
                    userExists(
                        $pdo,
                        (int)$previousLeaderId
                    )
                ) {

                    addDepartmentMember(
                        $pdo,
                        $deptId,
                        (int)$previousLeaderId
                    );

                }

                $stmt = $pdo->prepare(
                    "UPDATE departments
                     SET leader_id = ?
                     WHERE dept_id = ?"
                );

                $stmt->execute([
                    $leaderId,
                    $deptId
                ]);

                $result['leader_id'] = $leaderId;

                $message =
                    '部門管理者を変更しました。';

            }


            /* =============================
               メンバー追加
            ============================= */

            elseif ($action === 'add_members') {

                $userIds =
                    $data['user_ids'] ?? [];

                if (is_string($userIds)) {

                    $userIds =
                        json_decode($userIds, true);

                }

                if (
                    !is_array($userIds) ||
                    count($userIds) < 1 ||
                    count($userIds) > 100
                ) {

                    throw new InvalidArgumentException(
                        '追加するメンバーを選択してください。'
                    );

                }

                $validatedIds = [];

                foreach ($userIds as $userId) {

                    if (!validId($userId)) {

                        throw new InvalidArgumentException(
                            'ユーザーIDが正しくありません。'
                        );

                    }

                    $userId = (int)$userId;

                    if (!userExists($pdo, $userId)) {

                        throw new InvalidArgumentException(
                            '存在しないユーザーが含まれています。'
                        );

                    }

                    $validatedIds[$userId] = $userId;

                }

                $addedCount = 0;

                foreach ($validatedIds as $userId) {

                    if (
                        addDepartmentMember(
                            $pdo,
                            $deptId,
                            $userId
                        )
                    ) {

                        $addedCount++;

                    }
                }

                $result['added_count'] = $addedCount;

                $message =
                    $addedCount . '名のメンバーを追加しました。';

            }


            /* =============================
               メンバー削除
            ============================= */

            elseif ($action === 'remove_member') {

                if (!validId($data['user_id'] ?? null)) {

                    throw new InvalidArgumentException(
                        'ユーザーIDが正しくありません。'
                    );

                }

                $userId =
                    (int)$data['user_id'];

                if (
                    $userId ===
                    (int)$department['leader_id']
                ) {

                    throw new InvalidArgumentException(
                        '部門管理者は削除できません。先に管理者を変更してください。'
                    );

                }

                $stmt = $pdo->prepare(
                    "DELETE FROM department_members
                     WHERE dept_id = ?
                       AND user_id = ?"
                );

                $stmt->execute([
                    $deptId,
                    $userId
                ]);

                if ($stmt->rowCount() === 0) {

                    throw new InvalidArgumentException(
                        '指定された所属メンバーが見つかりません。'
                    );

                }

                $result['user_id'] = $userId;

                $message =
                    '部門メンバーを削除しました。';

            }


            /* =============================
               更新確定
            ============================= */

            $pdo->commit();


            /* 古いアイコン画像を削除 */

            if (
                $action === 'update_icon' &&
                $oldIconImage !== null &&
                $oldIconImage !== $iconData['icon_image']
            ) {

                deleteDepartmentIconImage(
                    $oldIconImage
                );

            }

            $newIconImage = null;


            /* 結果返却 */

            respond(
                true,
                $message,
                200,
                $result
            );

            break;


        /* =================================
           不正なアクション
        ================================= */

        default:

            respond(
                false,
                '指定された処理が存在しません。',
                400
            );

    }


/* ========================================
   入力エラー
======================================== */

} catch (InvalidArgumentException $e) {

    if ($pdo->inTransaction()) {

        $pdo->rollBack();

    }

    if ($newIconImage !== null) {

        deleteDepartmentIconImage(
            $newIconImage
        );

    }

    respond(
        false,
        $e->getMessage(),
        400
    );


/* ========================================
   その他のエラー
======================================== */

} catch (Throwable $e) {

    if ($pdo->inTransaction()) {

        $pdo->rollBack();

        if ($newIconImage !== null) {

            deleteDepartmentIconImage(
                $newIconImage
            );

        }

    }

    error_log(
        '部門APIエラー: ' .
        $e->getMessage()
    );

    respond(
        false,
        '部門情報の取得・更新に失敗しました。',
        500
    );

}