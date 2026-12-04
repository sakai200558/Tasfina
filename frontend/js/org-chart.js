/* ========================================
   Tasfina 組織図画面専用JavaScript
   部門管理・複数グループ・アイコン対応
======================================== */

document.addEventListener("DOMContentLoaded", () => {

    "use strict";

    /* =====================================
       API設定
    ===================================== */

    const API = "../../backend/department_api.php";

    const $ = id => document.getElementById(id);

    const first = (...ids) => ids.map($).find(Boolean);

    const tree = $("organizationTree");

    if (!tree) return;


    /* =====================================
       プリセットアイコン
    ===================================== */

    const icons = [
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


    /* =====================================
       プリセットカラー
    ===================================== */

    const colors = [
        "#5085c5",
        "#225479",
        "#0866d8",
        "#198754",
        "#dc3545",
        "#fd7e14",
        "#7952b3",
        "#d63384",
        "#0891b2",
        "#64748b"
    ];


    /* =====================================
       状態管理
    ===================================== */

    let data = {};

    let departments = [];

    let map = new Map();

    let children = new Map();

    let groups = [];

    let roots = [];

    let selected = "";

    let busy = false;

    let loading = false;

    let modal;

    let action;

    let target;

    let file = null;

    let previewUrl = "";

    let mode = "default";

    let icon = "diagram-3-fill";

    let color = "#5085c5";

    let userList = null;

    let opening = false;


    /* =====================================
       共通関数
    ===================================== */

    const id = value => {

        const number = Number(value);

        return Number.isSafeInteger(number) &&
            number > 0

            ? String(number)

            : "";

    };


    const esc = value => {

        return String(value ?? "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[character]
        );

    };


    const norm = value => {

        return String(value ?? "")
            .normalize("NFKC")
            .toLowerCase()
            .trim();

    };


    const text = (key, value) => {

        if ($(key)) {

            $(key).textContent = value ?? "—";

        }

    };


    const visible = (element, show) => {

        if (!element) return;

        element.hidden = !show;

        element.classList.toggle(
            "d-none",
            !show
        );

    };


    const error = message => {

        const element = first(
            "orgError",
            "orgLoadErrorMessage"
        );

        if (element) {

            element.textContent = message;

            visible(element, Boolean(message));

        } else if (message) {

            alert(message);

        }

    };


    function success(message) {

        const element = $("orgSuccess");

        if (!element) return;

        element.textContent = message;

        visible(element, Boolean(message));

    }


    /* =====================================
       部門編集権限
    ===================================== */

    const canManage = department => {

        return department?.can_manage === true &&

            String(data.role_code) !== "4000";

    };


    const members = department => {

        return Array.isArray(department.members)

            ? department.members

            : [];

    };


    const name = user => {

        return user?.display_name ||

            user?.name ||

            "名称未設定";

    };


    const safeColor = value => {

        return /^#[0-9a-f]{6}$/i.test(value || "")

            ? value

            : "#5085c5";

    };


    /* =====================================
       日付の表示
    ===================================== */

    function formatDate(value) {

        if (!value) return "未取得";

        const date = new Date(
            String(value).replace(" ", "T")
        );

        if (Number.isNaN(date.getTime())) {

            return String(value);

        }

        return date.toLocaleDateString("ja-JP");

    }


    /* =====================================
       アイコン画像URLの確認
    ===================================== */

    function safeIconUrl(department) {

        if (
            department?.icon_type !== "image" ||
            !department.icon_url
        ) {

            return "";

        }

        try {

            const url = new URL(
                department.icon_url,
                location.href
            );

            if (
                url.origin === location.origin &&
                url.pathname.endsWith(
                    "/backend/department_icon.php"
                )
            ) {

                return url.href;

            }

        } catch (error) {

            console.error(error);

        }

        return "";

    }


    /* =====================================
       部門アイコンHTML生成
    ===================================== */

    function iconHtml(
        department,
        className = "org-card-icon"
    ) {

        const iconName = icons.includes(
            department.icon_name
        )

            ? department.icon_name

            : "diagram-3-fill";


        const iconColor = safeColor(

            department.icon_type === "preset"

                ? department.icon_color

                : "#5085c5"

        );


        const imageUrl = safeIconUrl(department);


        return `
            <span
                class="${className}"
                data-icon-background="${iconColor}"
            >

                ${
                    imageUrl

                        ? `
                            <img
                                src="${esc(imageUrl)}"
                                alt=""
                            >
                        `

                        : `
                            <i
                                class="bi bi-${
                                    department.icon_type === "preset"

                                        ? iconName

                                        : "diagram-3-fill"
                                }"
                                aria-hidden="true"
                            ></i>
                        `
                }

            </span>
        `;

    }


    /* =====================================
       動的アイコンカラー適用
    ===================================== */

    function applyIconColors(container) {

        container.querySelectorAll(
            "[data-icon-background]"
        ).forEach(element => {

            const value = safeColor(
                element.dataset.iconBackground
            );

            element.style.setProperty(
                "--department-icon-color",
                value
            );

            element.style.backgroundColor = value;

        });

    }


    /* =====================================
       API通信
    ===================================== */

    async function request(
        actionName,
        payload = null
    ) {

        const url = new URL(
            API,
            location.href
        );

        const headers = {

            Accept: "application/json"

        };

        const options = {

            credentials: "same-origin",

            cache: "no-store",

            headers: headers

        };


        /* GET通信 */

        if (payload === null) {

            url.searchParams.set(
                "action",
                actionName
            );


        /* POST通信 */

        } else {

            options.method = "POST";

            headers["X-CSRF-Token"] =
                data.csrf_token || "";


            /* 画像アップロード */

            if (payload instanceof FormData) {

                payload.set(
                    "action",
                    actionName
                );

                options.body = payload;


            /* JSON通信 */

            } else {

                headers["Content-Type"] =
                    "application/json";

                options.body = JSON.stringify({

                    action: actionName,

                    ...payload

                });

            }

        }


        const response = await fetch(
            url,
            options
        );


        /* ログイン切れ */

        if (response.status === 401) {

            location.href = "login.html";

            throw new Error(
                "ログインが必要です。"
            );

        }


        /* JSON変換 */

        const result = await response.json()
            .catch(() => {

                throw new Error(
                    "サーバーから正常なJSONを取得できませんでした。"
                );

            });


        /* エラー確認 */

        if (
            !response.ok ||
            result.success !== true
        ) {

            throw new Error(

                result.message ||

                "処理に失敗しました。"

            );

        }

        return result;

    }


    /* =====================================
       ユーザー一覧取得
    ===================================== */

    async function loadUsers() {

        if (Array.isArray(userList)) {

            return userList;

        }

        const result = await request(
            "form_data"
        );

        if (!Array.isArray(result.users)) {

            throw new Error(
                "ユーザー情報を取得できませんでした。"
            );

        }

        userList = result.users.filter(
            user => Boolean(id(user.user_id))
        );

        if (result.csrf_token) {

            data.csrf_token = result.csrf_token;

        }

        return userList;

    }


    /* =====================================
       組織図データ整理
    ===================================== */

    function prepare(result) {

        if (!Array.isArray(result.departments)) {

            throw new Error(
                "部門データの形式が正しくありません。"
            );

        }

        data = result;

        map = new Map();

        children = new Map();

        roots = [];

        userList = null;


        /* 部門情報を整理 */

        departments = result.departments

            .filter(department =>

                id(department.dept_id) &&

                String(
                    department.dept_name || ""
                ).trim()

            )

            .map(department => ({

                ...department,

                dept_id: id(
                    department.dept_id
                ),

                group_id: id(
                    department.group_id
                ),

                parent_dept_id: id(
                    department.parent_dept_id
                ),

                leader_id: id(
                    department.leader_id
                )

            }));


        /* 部門IDの重複防止 */

        departments.forEach(department => {

            map.set(
                department.dept_id,
                department
            );

        });

        departments = [...map.values()];


        /* グループ一覧 */

        groups = [

            ...(
                Array.isArray(result.groups)

                    ? result.groups

                    : []
            )

        ];


        /* 自分のグループを追加 */

        if (

            result.group &&

            !groups.some(group =>

                id(group.group_id) ===
                id(result.group.group_id)

            )

        ) {

            groups.unshift(result.group);

        }


        /* 親子関係の構築 */

        departments.forEach(department => {


            /* 別グループの所属部門 */

            if (!groups.some(group =>

                id(group.group_id) ===
                department.group_id

            )) {

                groups.push({

                    group_id:
                        department.group_id,

                    group_name:
                        department.group_name ||
                        "所属グループ"

                });

            }


            /* 親部門の取得 */

            let parent = map.get(
                department.parent_dept_id
            );

            let cursor = parent;

            const visited = new Set([

                department.dept_id

            ]);


            /* 循環参照の防止 */

            while (cursor) {

                if (
                    visited.has(cursor.dept_id)
                ) {

                    parent = null;

                    break;

                }

                visited.add(
                    cursor.dept_id
                );

                cursor = map.get(
                    cursor.parent_dept_id
                );

            }


            /* 同じグループ内の親部門 */

            if (

                parent &&

                parent.group_id ===
                department.group_id

            ) {

                if (!children.has(parent.dept_id)) {

                    children.set(
                        parent.dept_id,
                        []
                    );

                }

                children.get(
                    parent.dept_id
                ).push(department);


            /* 親部門が存在しない場合 */

            } else {

                roots.push(department);

            }

        });


        /* グループIDの重複防止 */

        groups = [

            ...new Map(

                groups

                    .filter(group =>
                        id(group.group_id)
                    )

                    .map(group => [

                        id(group.group_id),

                        group

                    ])

            ).values()

        ];


        /* 自分のグループを先頭にする */

        const ownGroupId = id(
            result.group?.group_id
        );

        groups.sort((a, b) => {

            return Number(
                id(b.group_id) === ownGroupId
            ) - Number(
                id(a.group_id) === ownGroupId
            );

        });

    }


    /* =====================================
       メンバーカード生成
    ===================================== */

    function memberCard(user, department) {

        const userId = id(user.user_id);

        const isManager =
            userId === department.leader_id;

        return `
            <button
                type="button"
                class="org-member-card ${
                    isManager ? "is-manager" : ""
                }"
                data-belongs-to="${department.dept_id}"
                data-member-id="${userId}"
            >

                <span class="org-member-avatar">

                    <i class="bi bi-person-fill"></i>

                </span>

                <span class="org-member-text">

                    <strong class="org-member-name">

                        ${esc(name(user))}

                    </strong>

                    <small class="org-member-role">

                        ${
                            esc(
                                user.job_title ||
                                "メンバー"
                            )
                        }

                    </small>

                </span>

                ${
                    isManager

                        ? `
                            <span class="org-manager-badge">

                                <i class="bi bi-star-fill"></i>

                                管理者

                            </span>
                        `

                        : ""
                }

            </button>
        `;

    }


    /* =====================================
       部門カード・階層生成
    ===================================== */

    function branch(
        department,
        index,
        depth = 0
    ) {

        const list = members(department)

            .slice()

            .sort((a, b) => {

                const aManager =

                    id(a.user_id) ===
                    department.leader_id;

                const bManager =

                    id(b.user_id) ===
                    department.leader_id;

                return Number(bManager) -
                    Number(aManager) ||

                    name(a).localeCompare(
                        name(b),
                        "ja"
                    );

            });


        const wrapperClass = depth

            ? "org-team-item org-child-item"

            : `org-branch org-color-${index % 6}`;


        const cardClass = depth

            ? "org-team-card org-child-card"

            : "org-department-card";


        const childDepartments =

            children.get(
                department.dept_id
            ) || [];


        return `
            <div
                class="${wrapperClass}"
                data-department="${department.dept_id}"
            >

                <!-- 部門カード -->

                <button
                    type="button"
                    class="org-card ${cardClass}"
                    data-department-id="${department.dept_id}"
                    aria-pressed="false"
                >

                    <div class="org-card-header">

                        ${iconHtml(department)}

                        ${esc(department.dept_name)}

                    </div>


                    <div class="org-card-body">

                        <div class="org-card-avatar">

                            <i class="bi bi-person-fill"></i>

                        </div>

                        <div class="org-card-person">

                            <strong>

                                ${
                                    esc(
                                        department.leader_name ||
                                        "管理者未設定"
                                    )
                                }

                            </strong>

                            <small>

                                部門管理者

                            </small>

                        </div>

                        <span class="org-card-count">

                            <i class="bi bi-people-fill"></i>

                            ${list.length}名

                        </span>

                    </div>

                    ${
                        department.description

                            ? `
                                <div class="org-card-description">

                                    ${esc(department.description)}

                                </div>
                            `

                            : ""
                    }

                </button>


                <!-- 所属メンバー -->

                <div class="org-members">

                    <div class="org-members-title">

                        <span>

                            <i class="bi bi-people-fill"></i>

                            所属メンバー

                        </span>

                        <span>

                            ${list.length}名

                        </span>

                    </div>

                    ${
                        list.map(user =>

                            memberCard(
                                user,
                                department
                            )

                        ).join("") ||

                        `
                            <p class="org-members-empty">

                                所属メンバーがいません。

                            </p>
                        `
                    }

                </div>


                <!-- 下位部門 -->

                ${
                    childDepartments.length

                        ? `
                            <div class="org-teams org-child-departments">

                                ${
                                    childDepartments.map(child =>

                                        branch(
                                            child,
                                            index,
                                            depth + 1
                                        )

                                    ).join("")
                                }

                            </div>
                        `

                        : ""
                }

            </div>
        `;

    }


    /* =====================================
       グループ単位の組織図生成
    ===================================== */

    function render() {

        tree.innerHTML = groups.map(group => {

            const groupId = id(
                group.group_id
            );

            const groupDepartments =

                departments.filter(department =>

                    department.group_id === groupId

                );

            const groupRoots =

                roots.filter(department =>

                    department.group_id === groupId

                );

            const ownGroup =

                groupId === id(
                    data.group?.group_id
                );


            return `
                <section
                    class="org-group-tree mb-5"
                    data-group-id="${groupId}"
                >

                    <div class="org-tree-root">

                        <div class="org-card org-root-card">

                            <div class="org-card-header">

                                <i class="bi bi-building"></i>

                                ${esc(group.group_name)}

                            </div>

                            <div class="org-card-body">

                                <div class="org-card-avatar">

                                    <i class="bi bi-people-fill"></i>

                                </div>

                                <div class="org-card-person">

                                    <strong>

                                        ${
                                            esc(
                                                group.owner_name ||
                                                "グループ"
                                            )
                                        }

                                    </strong>

                                    <small>

                                        ${
                                            ownGroup

                                                ? "自分のグループ"

                                                : "所属部門のあるグループ"
                                        }

                                    </small>

                                    <small>

                                        ${groupDepartments.length}部門

                                    </small>

                                </div>

                            </div>

                        </div>

                    </div>


                    <div class="org-tree-branches">

                        ${
                            groupRoots.map(

                                (department, index) =>

                                    branch(
                                        department,
                                        index
                                    )

                            ).join("")
                        }

                    </div>

                </section>
            `;

        }).join("");


        /* グループ情報 */

        const groupName =

            data.group?.group_name ||

            "所属グループ";


        text(

            "orgGroupName",

            groups.length > 1

                ? `${groupName} ほか ${groups.length - 1}グループ`

                : groupName

        );


        text(
            "orgDepartmentCount",
            departments.length
        );


        const uniqueMembers = new Set(

            departments.flatMap(department =>

                members(department).map(user =>

                    id(user.user_id)

                ).filter(Boolean)

            )

        );


        text(
            "orgMemberCount",
            uniqueMembers.size
        );


        visible(
            $("orgGroupInfo"),
            true
        );


        visible(

            first(
                "orgEmpty",
                "orgEmptyState"
            ),

            departments.length === 0

        );


        /* 部門追加権限 */

        visible(

            first(
                "orgAddButton",
                "orgAddDepartmentButton"
            ),

            data.can_create === true

        );


        visible(

            $("orgEmptyAddButton"),

            data.can_create === true

        );


        applyIconColors(tree);

        filter();

        detail();

    }


    /* =====================================
       検索・表示階層切り替え
    ===================================== */

    function filter() {

        const keyword = norm(
            $("orgSearch")?.value
        );

        const departmentOnly =

            $("orgLevel")?.value ===
            "department";


        tree.classList.toggle(

            "department-only",

            departmentOnly

        );


        let anyMatch = false;


        /* 部門を再帰的に検索 */

        function visit(
            department,
            inherited = false
        ) {

            const wrapper = tree.querySelector(

                `[data-department="${department.dept_id}"]`

            );

            if (!wrapper) return false;


            /* 部門名・説明・管理者検索 */

            const ownMatch =

                Boolean(keyword) &&

                norm([

                    department.dept_name,

                    department.description,

                    department.leader_name

                ].join(" ")).includes(keyword);


            /* 所属メンバー検索 */

            const memberMatch =

                members(department).some(user =>

                    norm(

                        name(user) + " " +

                        (user.job_title || "")

                    ).includes(keyword)

                );


            let childMatch = false;


            /* 子部門検索 */

            for (

                const child of

                children.get(
                    department.dept_id
                ) || []

            ) {

                if (

                    visit(
                        child,
                        inherited || ownMatch
                    )

                ) {

                    childMatch = true;

                }

            }


            const show =

                !keyword ||

                inherited ||

                ownMatch ||

                (
                    !departmentOnly &&

                    (memberMatch || childMatch)
                );


            wrapper.classList.toggle(

                "search-hidden",

                !show

            );


            wrapper.querySelector(

                ":scope > .org-card"

            )?.classList.toggle(

                "search-match",

                ownMatch

            );


            /* メンバーカード検索 */

            const memberList = wrapper.querySelector(
                ":scope > .org-members"
            );

            if (memberList) {

                memberList.querySelectorAll(

                    "[data-member-id]"

                ).forEach(card => {

                    const user = members(department)
                        .find(user =>

                            id(user.user_id) ===
                            card.dataset.memberId

                        );

                    const match =

                        Boolean(keyword) &&

                        norm(

                            name(user) + " " +

                            (user?.job_title || "")

                        ).includes(keyword);


                    card.classList.toggle(

                        "search-match",

                        match

                    );


                    card.classList.toggle(

                        "search-hidden",

                        Boolean(keyword) &&

                        !inherited &&

                        !ownMatch &&

                        !match

                    );

                });

            }

            return show;

        }


        /* グループごとの検索 */

        for (const group of groups) {

            const groupId = id(
                group.group_id
            );

            const section = tree.querySelector(

                `[data-group-id="${groupId}"]`

            );

            if (!section) continue;


            const groupMatch =

                Boolean(keyword) &&

                norm(
                    group.group_name
                ).includes(keyword);


            let found = false;


            const groupRoots = roots.filter(

                department =>

                    department.group_id === groupId

            );


            for (const department of groupRoots) {

                if (

                    visit(
                        department,
                        groupMatch
                    )

                ) {

                    found = true;

                }

            }


            visible(

                section,

                !keyword ||

                groupMatch ||

                found

            );


            anyMatch =

                anyMatch ||

                groupMatch ||

                found;


            /* 接続線の調整 */

            const branches = [

                ...section.querySelectorAll(

                    ".org-tree-branches > .org-branch"

                )

            ];


            branches.forEach(branch => {

                branch.classList.remove(

                    "is-first-visible",

                    "is-last-visible"

                );

            });


            const shown = branches.filter(

                branch =>

                    !branch.classList.contains(
                        "search-hidden"
                    )

            );


            shown[0]?.classList.add(

                "is-first-visible"

            );


            shown.at(-1)?.classList.add(

                "is-last-visible"

            );


            visible(

                section.querySelector(
                    ".org-tree-branches"
                ),

                shown.length > 0

            );

        }


        visible(

            $("orgNoResults"),

            Boolean(keyword) && !anyMatch

        );

    }


    /* =====================================
       部門詳細パネル
    ===================================== */

    const detailContent = first(

        "departmentDetailContent",

        "orgDetailContent"

    );


    const detailEmpty = first(

        "departmentDetailEmpty",

        "orgDetailEmpty"

    );


    /* =====================================
       部門詳細描画
    ===================================== */

    function detail() {

        const department = map.get(selected);


        visible(

            detailEmpty,

            !department

        );


        visible(

            detailContent,

            Boolean(department)

        );


        /* 選択中の部門を強調 */

        tree.querySelectorAll(

            "[data-department-id]"

        ).forEach(button => {

            const isSelected =

                button.dataset.departmentId ===
                selected;


            button.classList.toggle(

                "is-selected",

                isSelected

            );


            button.setAttribute(

                "aria-pressed",

                String(isSelected)

            );

        });


        /* 編集権限 */

        const manage = canManage(department);

        const headerEditButton = $(
            "editDepartmentButton"
        );


        visible(

            headerEditButton,

            Boolean(department) && manage

        );


        if (headerEditButton) {

            headerEditButton.disabled = !manage;

        }


        if (!department || !detailContent) {

            return;

        }


        const group = groups.find(group =>

            id(group.group_id) ===
            department.group_id

        );


        const parent = map.get(

            department.parent_dept_id

        );


        const departmentMembers =

            members(department).slice().sort(

                (a, b) =>

                    Number(
                        id(b.user_id) ===
                        department.leader_id
                    ) -

                    Number(
                        id(a.user_id) ===
                        department.leader_id
                    ) ||

                    name(a).localeCompare(
                        name(b),
                        "ja"
                    )

            );


        const childDepartments =

            children.get(
                department.dept_id
            ) || [];


        const leader = departmentMembers.find(

            user =>

                id(user.user_id) ===
                department.leader_id

        );


        /* 編集ボタン生成 */

        const button = (
            actionName,
            label
        ) => {

            return manage

                ? `
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-primary"
                        data-org-action="${actionName}"
                    >

                        ${label}

                    </button>
                `

                : "";

        };


        detailContent.innerHTML = `

            <!-- 部門プロフィール -->

            <div class="org-department-profile">

                <div class="org-department-icon-wrapper">

                    ${
                        iconHtml(
                            department,
                            "org-department-icon"
                        )
                    }

                    ${
                        manage

                            ? `
                                <button
                                    type="button"
                                    class="org-department-icon-edit"
                                    data-org-action="update_icon"
                                    title="部門アイコンを変更"
                                    aria-label="部門アイコンを変更"
                                >

                                    <i class="bi bi-camera-fill"></i>

                                </button>
                            `

                            : ""
                    }

                </div>


                <div class="org-department-profile-text">

                    <h3>

                        ${esc(department.dept_name)}

                    </h3>

                    <p>

                        ${
                            esc(

                                group?.group_name ||

                                department.group_name ||

                                "所属グループ"

                            )
                        }

                    </p>

                    <span class="org-department-member-count">

                        <i class="bi bi-people-fill"></i>

                        ${departmentMembers.length}名

                    </span>

                </div>

            </div>


            <!-- 閲覧専用 -->

            ${
                !manage

                    ? `
                        <div class="org-readonly-notice">

                            <i class="bi bi-eye-fill"></i>

                            この部門は閲覧のみ可能です。

                        </div>
                    `

                    : ""
            }


            <!-- 基本情報 -->

            <section class="org-detail-section">

                <div class="org-section-heading">

                    <h3>

                        <i class="bi bi-info-circle"></i>

                        基本情報

                    </h3>

                </div>

                <dl class="org-department-info">

                    <div>

                        <dt>部門ID</dt>

                        <dd>

                            ${department.dept_id}

                        </dd>

                    </div>

                    <div>

                        <dt>所属グループ</dt>

                        <dd>

                            ${
                                esc(

                                    group?.group_name ||

                                    department.group_name ||

                                    "未設定"

                                )
                            }

                        </dd>

                    </div>

                    <div>

                        <dt>上位部門</dt>

                        <dd>

                            ${
                                esc(

                                    parent?.dept_name ||

                                    (
                                        department.parent_dept_id

                                            ? "閲覧範囲外または未取得"

                                            : "なし（最上位部門）"
                                    )

                                )
                            }

                        </dd>

                    </div>

                    <div>

                        <dt>作成日</dt>

                        <dd>

                            ${
                                esc(
                                    formatDate(
                                        department.created_at
                                    )
                                )
                            }

                        </dd>

                    </div>

                </dl>

            </section>


            <!-- 部門の説明 -->

            <section class="org-detail-section">

                <div class="org-section-heading">

                    <h3>

                        <i class="bi bi-card-text"></i>

                        部門の説明

                    </h3>

                    ${
                        button(

                            "update_department",

                            '<i class="bi bi-pencil"></i> 編集'

                        )
                    }

                </div>

                <div class="org-department-description">

                    ${
                        esc(

                            department.description ||

                            "説明は設定されていません。"

                        )
                    }

                </div>

            </section>


            <!-- 部門管理者 -->

            <section class="org-detail-section">

                <div class="org-section-heading">

                    <h3>

                        <i class="bi bi-person-badge"></i>

                        部門管理者

                    </h3>

                    ${
                        button(

                            "change_leader",

                            '<i class="bi bi-arrow-repeat"></i> 変更'

                        )
                    }

                </div>

                <div class="org-department-manager">

                    <span class="org-detail-member-avatar">

                        <i class="bi bi-person-fill"></i>

                    </span>

                    <span class="org-detail-member-text">

                        <strong>

                            ${
                                esc(

                                    department.leader_name ||

                                    leader?.display_name ||

                                    "未設定"

                                )
                            }

                        </strong>

                        <small>

                            ${
                                esc(

                                    leader?.job_title ||

                                    "部門管理者"

                                )
                            }

                        </small>

                    </span>

                </div>

            </section>


            <!-- 所属メンバー -->

            <section class="org-detail-section">

                <div class="org-section-heading">

                    <h3>

                        <i class="bi bi-people-fill"></i>

                        所属メンバー

                        <span class="org-section-count">

                            （${departmentMembers.length}名）

                        </span>

                    </h3>

                    ${
                        button(

                            "add_members",

                            '<i class="bi bi-person-plus-fill"></i> 追加'

                        )
                    }

                </div>


                <!-- メンバー検索 -->

                <div class="org-detail-member-search">

                    <i class="bi bi-search"></i>

                    <input
                        type="search"
                        id="orgDynamicMemberSearch"
                        class="form-control"
                        placeholder="所属メンバーを検索"
                        aria-label="所属メンバーを検索"
                    >

                </div>


                <!-- メンバー一覧 -->

                <div class="org-detail-member-list">

                    ${
                        departmentMembers.map(user => {

                            const userId = id(
                                user.user_id
                            );

                            const isManager =

                                userId ===
                                department.leader_id;


                            return `
                                <div
                                    class="org-detail-member-item"
                                    data-search="${
                                        esc(
                                            norm(
                                                name(user) + " " +
                                                (user.job_title || "")
                                            )
                                        )
                                    }"
                                >

                                    <span class="org-detail-member-avatar">

                                        <i class="bi bi-person-fill"></i>

                                    </span>

                                    <span class="org-detail-member-text">

                                        <strong>

                                            ${esc(name(user))}

                                        </strong>

                                        <small>

                                            ${
                                                isManager

                                                    ? "部門管理者"

                                                    : esc(
                                                        user.job_title ||
                                                        "メンバー"
                                                    )
                                            }

                                        </small>

                                    </span>

                                    ${
                                        isManager

                                            ? `
                                                <span class="org-manager-badge">

                                                    管理者

                                                </span>
                                            `

                                            : ""
                                    }

                                    ${
                                        manage && !isManager

                                            ? `
                                                <button
                                                    type="button"
                                                    class="btn btn-sm btn-outline-danger"
                                                    data-org-action="remove_member"
                                                    data-user="${userId}"
                                                    aria-label="メンバーを削除"
                                                    title="メンバーを削除"
                                                >

                                                    <i class="bi bi-trash"></i>

                                                </button>
                                            `

                                            : ""
                                    }

                                </div>
                            `;

                        }).join("") ||

                        `
                            <p class="org-detail-list-empty">

                                所属メンバーがいません。

                            </p>
                        `
                    }

                </div>

                <p
                    id="orgDynamicMemberNoResults"
                    class="org-detail-list-empty"
                    hidden
                >

                    該当するメンバーがいません。

                </p>

            </section>


            <!-- 下位部門 -->

            <section class="org-detail-section">

                <div class="org-section-heading">

                    <h3>

                        <i class="bi bi-diagram-3"></i>

                        下位部門

                        <span class="org-section-count">

                            （${childDepartments.length}件）

                        </span>

                    </h3>

                </div>

                <div class="org-detail-child-list">

                    ${
                        childDepartments.map(child => `

                            <button
                                type="button"
                                class="btn btn-outline-secondary"
                                data-select-dept="${child.dept_id}"
                            >

                                ${iconHtml(child)}

                                ${esc(child.dept_name)}

                                <i class="bi bi-chevron-right"></i>

                            </button>

                        `).join("") ||

                        `
                            <p class="org-detail-list-empty">

                                下位部門はありません。

                            </p>
                        `
                    }

                </div>

            </section>

        `;


        applyIconColors(detailContent);

    }


    /* =====================================
       部門選択
    ===================================== */

    function select(value) {

        selected = map.has(id(value))

            ? id(value)

            : "";

        detail();

    }


    /* =====================================
       組織図取得
    ===================================== */

    async function load() {

        if (loading) return;

        loading = true;

        error("");

        visible(
            $("orgLoading"),
            true
        );


        if ($("orgSearch")) {

            $("orgSearch").disabled = true;

        }


        if ($("orgLevel")) {

            $("orgLevel").disabled = true;

        }


        try {

            const result = await request(

                "organization"

            );

            prepare(result);


            /* 選択状態を復元 */

            if (!map.has(selected)) {

                selected = "";

            }

            render();

        } catch (exception) {

            console.error(exception);

            tree.innerHTML = "";

            map.clear();

            selected = "";

            detail();

            visible(
                $("orgGroupInfo"),
                false
            );

            visible(
                $("orgNoResults"),
                false
            );

            error(exception.message);

        } finally {

            loading = false;

            visible(
                $("orgLoading"),
                false
            );


            if ($("orgSearch")) {

                $("orgSearch").disabled = false;

            }


            if ($("orgLevel")) {

                $("orgLevel").disabled = false;

            }

        }

    }


    /* =====================================
       共通編集モーダル生成
    ===================================== */

    const shell = document.createElement("div");

    shell.className = "modal fade org-modal";

    shell.id = "orgDynamicModal";

    shell.tabIndex = -1;

    shell.setAttribute(

        "aria-labelledby",

        "orgDynamicTitle"

    );

    shell.setAttribute(

        "aria-hidden",

        "true"

    );


    shell.innerHTML = `

        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">

            <div class="modal-content">

                <form id="orgDynamicForm">

                    <div class="modal-header">

                        <h2
                            class="modal-title fs-5"
                            id="orgDynamicTitle"
                        ></h2>

                        <button
                            type="button"
                            class="btn-close"
                            data-bs-dismiss="modal"
                            aria-label="閉じる"
                        ></button>

                    </div>


                    <div class="modal-body">

                        <div
                            class="alert alert-danger"
                            id="orgDynamicError"
                            role="alert"
                            hidden
                        ></div>

                        <div id="orgDynamicBody"></div>

                    </div>


                    <div class="modal-footer">

                        <button
                            type="button"
                            class="btn btn-outline-secondary"
                            data-bs-dismiss="modal"
                        >

                            キャンセル

                        </button>

                        <button
                            type="submit"
                            class="btn btn-primary"
                            id="orgDynamicSave"
                        >

                            保存する

                        </button>

                    </div>

                </form>

            </div>

        </div>

    `;


    document.body.append(shell);


    /* =====================================
       モーダルエラー表示
    ===================================== */

    function modalError(message) {

        text(
            "orgDynamicError",
            message
        );

        visible(

            $("orgDynamicError"),

            Boolean(message)

        );

    }


    /* =====================================
       選択画像の解除
    ===================================== */

    function resetFile() {

        if (previewUrl) {

            URL.revokeObjectURL(previewUrl);

        }

        previewUrl = "";

        file = null;

        const input = $("orgDynamicFile");

        if (input) {

            input.value = "";

        }

        text(
            "orgDynamicFileName",
            ""
        );

        visible(
            $("orgDynamicFileInfo"),
            false
        );

    }


    /* =====================================
       アイコンプレビュー
    ===================================== */

    function iconPreview() {

        const preview = $("orgDynamicPreview");

        if (!preview) return;


        const imageUrl =

            previewUrl ||

            safeIconUrl(target);


        if (

            mode === "image" &&

            imageUrl

        ) {

            preview.innerHTML = `

                <img
                    src="${esc(imageUrl)}"
                    alt="アイコンプレビュー"
                >

            `;

        } else {

            preview.innerHTML = `

                <i class="bi bi-${
                    mode === "preset"

                        ? icon

                        : "diagram-3-fill"
                }"></i>

            `;

        }


        const background =

            mode === "preset"

                ? color

                : "#5085c5";


        preview.style.setProperty(

            "--department-icon-color",

            background

        );


        preview.style.backgroundColor = background;


        /* 種類ごとの表示 */

        visible(

            $("orgDynamicDefault"),

            mode === "default"

        );


        visible(

            $("orgDynamicPreset"),

            mode === "preset"

        );


        visible(

            $("orgDynamicImage"),

            mode === "image"

        );


        /* 選択中のアイコン */

        shell.querySelectorAll(

            "[data-icon-name]"

        ).forEach(button => {

            const active =

                button.dataset.iconName === icon;


            button.setAttribute(

                "aria-pressed",

                String(active)

            );


            button.classList.toggle(

                "is-selected",

                active

            );

        });


        /* 選択中の背景色 */

        shell.querySelectorAll(

            "[data-icon-color]"

        ).forEach(button => {

            const active =

                button.dataset.iconColor === color;


            button.setAttribute(

                "aria-pressed",

                String(active)

            );


            button.classList.toggle(

                "is-selected",

                active

            );

        });


        /* 選択中の種類 */

        shell.querySelectorAll(

            '[name="orgDynamicMode"]'

        ).forEach(input => {

            input.checked = input.value === mode;

            input.closest(

                ".department-icon-mode-option"

            )?.classList.toggle(

                "is-selected",

                input.checked

            );

        });


        text(

            "orgDynamicSelectedIcon",

            `選択中：${icon}`

        );


        text(

            "orgDynamicColorValue",

            color.toUpperCase()

        );


        if ($("orgDynamicColor")) {

            $("orgDynamicColor").value = color;

        }

    }


    /* =====================================
       画像選択・検証
    ===================================== */

    async function pickFile(selectedFile) {

        if (!selectedFile || busy) return;


        const allowedTypes = [

            "image/jpeg",

            "image/png",

            "image/webp"

        ];


        /* ファイル形式確認 */

        if (

            !allowedTypes.includes(
                selectedFile.type
            )

        ) {

            modalError(

                "JPG・PNG・WebP形式の画像を選択してください。"

            );

            return;

        }


        /* ファイル容量確認 */

        if (

            selectedFile.size === 0 ||

            selectedFile.size > 5 * 1024 * 1024

        ) {

            modalError(

                "5MB以下の画像を選択してください。"

            );

            return;

        }


        /* 画像サイズ確認 */

        const temporaryUrl = URL.createObjectURL(
            selectedFile
        );

        const currentTarget = target;


        try {

            const image = new Image();

            image.src = temporaryUrl;

            await image.decode();


            if (

                image.naturalWidth > 4096 ||

                image.naturalHeight > 4096

            ) {

                throw new Error(

                    "画像は縦横4096px以内にしてください。"

                );

            }


            if (

                target !== currentTarget ||

                !shell.classList.contains("show") ||

                busy

            ) {

                return;

            }


            resetFile();

            file = selectedFile;

            previewUrl = URL.createObjectURL(
                selectedFile
            );


            text(

                "orgDynamicFileName",

                selectedFile.name

            );


            text(

                "orgDynamicFileSize",

                `${(selectedFile.size / 1024).toFixed(1)} KB`

            );


            visible(

                $("orgDynamicFileInfo"),

                true

            );


            modalError("");

            iconPreview();

        } catch (exception) {

            modalError(

                exception.message ||

                "画像を読み込めませんでした。"

            );

        } finally {

            URL.revokeObjectURL(temporaryUrl);

        }

    }


    /* =====================================
       編集モーダルを開く
    ===================================== */

    async function open(
        actionName,
        userId = null
    ) {

        const department = map.get(selected);

        if (

            !canManage(department) ||

            busy ||

            opening

        ) {

            return;

        }


        opening = true;

        target = department;

        action = actionName;

        resetFile();

        modalError("");


        const body = $("orgDynamicBody");


        const titles = {

            update_department: "部門情報の編集",

            change_leader: "部門管理者の変更",

            add_members: "メンバーを追加",

            remove_member: "メンバーの削除",

            update_icon: "部門アイコンの変更"

        };


        text(

            "orgDynamicTitle",

            titles[actionName] || "部門編集"

        );


        text(

            "orgDynamicSave",

            actionName === "remove_member"

                ? "削除する"

                : "保存する"

        );


        $("orgDynamicSave").classList.toggle(

            "btn-danger",

            actionName === "remove_member"

        );


        $("orgDynamicSave").classList.toggle(

            "btn-primary",

            actionName !== "remove_member"

        );


        let users = [];


        try {


            /* ユーザー一覧が必要な処理 */

            if (

                actionName === "change_leader" ||

                actionName === "add_members"

            ) {

                users = await loadUsers();

            }


            /* 部門情報編集 */

            if (actionName === "update_department") {

                body.innerHTML = `

                    <div class="mb-3">

                        <label
                            class="form-label"
                            for="orgDynamicName"
                        >

                            部門名

                            <span class="text-danger">*</span>

                        </label>

                        <input
                            type="text"
                            id="orgDynamicName"
                            class="form-control"
                            maxlength="50"
                            required
                            value="${esc(department.dept_name)}"
                        >

                        <div class="org-character-count">

                            <span id="orgDynamicNameCount">

                                ${Array.from(department.dept_name).length}

                            </span>

                            / 50

                        </div>

                    </div>


                    <div class="mb-3">

                        <label
                            class="form-label"
                            for="orgDynamicDescription"
                        >

                            部門の説明

                        </label>

                        <textarea
                            id="orgDynamicDescription"
                            class="form-control"
                            maxlength="300"
                            rows="5"
                        >${esc(department.description)}</textarea>

                        <div class="org-character-count">

                            <span id="orgDynamicDescriptionCount">

                                ${
                                    Array.from(
                                        department.description || ""
                                    ).length
                                }

                            </span>

                            / 300

                        </div>

                    </div>

                `;

            }


            /* 部門管理者変更 */

            if (actionName === "change_leader") {

                body.innerHTML = `

                    <div class="org-current-manager mb-3">

                        <span>

                            現在の管理者

                        </span>

                        <strong>

                            ${
                                esc(

                                    department.leader_name ||

                                    "未設定"

                                )
                            }

                        </strong>

                    </div>


                    <label
                        class="form-label"
                        for="orgDynamicLeader"
                    >

                        新しい管理者

                    </label>


                    <select
                        class="form-select"
                        id="orgDynamicLeader"
                        required
                    >

                        <option value="">

                            選択してください

                        </option>

                        ${
                            users.map(user => `

                                <option
                                    value="${id(user.user_id)}"
                                    ${
                                        id(user.user_id) ===
                                        department.leader_id

                                            ? "selected"

                                            : ""
                                    }
                                >

                                    ${esc(name(user))}

                                </option>

                            `).join("")
                        }

                    </select>


                    <div class="org-modal-help mt-3">

                        <p>

                            新しい管理者が部門に所属していない場合は、
                            所属メンバーにも追加されます。

                        </p>

                        <p>

                            現在の管理者は変更後も所属メンバーとして残ります。

                        </p>

                    </div>

                `;

            }


            /* メンバー追加 */

            if (actionName === "add_members") {

                const existing = new Set(

                    members(department).map(user =>

                        id(user.user_id)

                    )

                );

                if (department.leader_id) {

                    existing.add(department.leader_id);

                }


                const candidates = users.filter(

                    user =>

                        !existing.has(
                            id(user.user_id)
                        )

                );


                body.innerHTML = `

                    <p class="org-modal-help">

                        ${esc(department.dept_name)} に追加するメンバーを選択してください。

                    </p>


                    <input
                        class="form-control mb-3"
                        id="orgDynamicUserSearch"
                        type="search"
                        placeholder="メンバーを検索"
                    >


                    <div class="org-modal-member-list">

                        ${
                            candidates.map(user => `

                                <label
                                    class="org-modal-member-item"
                                    data-search="${
                                        esc(
                                            norm(
                                                name(user) + " " +
                                                (user.job_title || "")
                                            )
                                        )
                                    }"
                                >

                                    <input
                                        type="checkbox"
                                        class="form-check-input"
                                        name="orgDynamicUser"
                                        value="${id(user.user_id)}"
                                    >

                                    <span class="org-detail-member-avatar">

                                        <i class="bi bi-person-fill"></i>

                                    </span>

                                    <span class="org-detail-member-text">

                                        <strong>

                                            ${esc(name(user))}

                                        </strong>

                                        <small>

                                            ${
                                                esc(
                                                    user.job_title ||
                                                    "メンバー"
                                                )
                                            }

                                        </small>

                                    </span>

                                </label>

                            `).join("") ||

                            `
                                <p class="org-detail-list-empty">

                                    追加できるユーザーがいません。

                                </p>
                            `
                        }

                    </div>


                    <div class="org-selected-member-count">

                        選択中：

                        <strong id="orgDynamicSelectedCount">

                            0

                        </strong>

                        名

                    </div>

                `;

            }


            /* メンバー削除 */

            if (actionName === "remove_member") {

                const user = members(department)
                    .find(user =>

                        id(user.user_id) === id(userId)

                    );


                if (

                    !user ||

                    id(userId) === department.leader_id

                ) {

                    throw new Error(

                        "このメンバーは削除できません。"

                    );

                }


                body.innerHTML = `

                    <p>

                        以下のメンバーを部門から削除しますか？

                    </p>


                    <div class="org-remove-member-target">

                        <span class="org-detail-member-avatar">

                            <i class="bi bi-person-fill"></i>

                        </span>

                        <strong>

                            ${esc(name(user))}

                        </strong>

                    </div>


                    <p class="mt-3">

                        対象部門：${esc(department.dept_name)}

                    </p>


                    <div class="alert alert-warning mb-0">

                        部門への所属のみが解除されます。
                        ユーザーアカウント自体は削除されません。

                    </div>


                    <input
                        type="hidden"
                        id="orgDynamicRemove"
                        value="${id(userId)}"
                    >

                `;

            }


            /* 部門アイコン変更 */

            if (actionName === "update_icon") {

                mode = [

                    "default",

                    "preset",

                    "image"

                ].includes(department.icon_type)

                    ? department.icon_type

                    : "default";


                icon = icons.includes(
                    department.icon_name
                )

                    ? department.icon_name

                    : "diagram-3-fill";


                color = safeColor(
                    department.icon_color
                );


                body.innerHTML = `

                    <!-- プレビュー -->

                    <div class="department-icon-preview-area">

                        <div
                            class="department-icon-preview"
                            id="orgDynamicPreview"
                        ></div>

                        <div class="department-icon-preview-text">

                            <h3>

                                ${esc(department.dept_name)}

                            </h3>

                            <p>

                                アイコンプレビュー

                            </p>

                        </div>

                    </div>


                    <!-- アイコン種類 -->

                    <h3 class="department-icon-section-title">

                        アイコンの種類

                    </h3>


                    <div class="department-icon-mode-list">

                        ${
                            [

                                ["default", "デフォルト"],

                                ["preset", "アイコン"],

                                ["image", "画像"]

                            ].map(([value, label]) => `

                                <label class="department-icon-mode-option">

                                    <input
                                        type="radio"
                                        name="orgDynamicMode"
                                        value="${value}"
                                        ${mode === value ? "checked" : ""}
                                    >

                                    <span>

                                        ${label}

                                    </span>

                                </label>

                            `).join("")
                        }

                    </div>


                    <!-- デフォルト -->

                    <div
                        id="orgDynamicDefault"
                        class="department-icon-panel"
                    >

                        <div class="department-icon-default-info">

                            <i class="bi bi-info-circle"></i>

                            Tasfina標準の部門アイコンを使用します。

                        </div>

                    </div>


                    <!-- プリセット -->

                    <div
                        id="orgDynamicPreset"
                        class="department-icon-panel"
                    >

                        <h3 class="department-icon-section-title">

                            アイコンを選択

                        </h3>


                        <div class="department-icon-grid">

                            ${
                                icons.map(iconName => `

                                    <button
                                        type="button"
                                        class="department-icon-option"
                                        data-icon-name="${iconName}"
                                        aria-label="${iconName}"
                                        title="${iconName}"
                                        aria-pressed="false"
                                    >

                                        <i class="bi bi-${iconName}"></i>

                                    </button>

                                `).join("")
                            }

                        </div>


                        <p
                            id="orgDynamicSelectedIcon"
                            class="department-icon-selected-name"
                        ></p>


                        <h3 class="department-icon-section-title">

                            背景色

                        </h3>


                        <div class="department-icon-color-list">

                            ${
                                colors.map(value => `

                                    <button
                                        type="button"
                                        class="department-icon-color-option"
                                        data-icon-color="${value}"
                                        aria-label="${value}"
                                        aria-pressed="false"
                                        title="${value}"
                                    >

                                        <i class="bi bi-check-lg"></i>

                                    </button>

                                `).join("")
                            }

                        </div>


                        <div class="department-icon-custom-color">

                            <label for="orgDynamicColor">

                                カスタムカラー

                            </label>

                            <input
                                type="color"
                                id="orgDynamicColor"
                                value="${color}"
                            >

                            <span id="orgDynamicColorValue">

                                ${color.toUpperCase()}

                            </span>

                        </div>

                    </div>


                    <!-- 画像アップロード -->

                    <div
                        id="orgDynamicImage"
                        class="department-icon-panel"
                    >

                        <h3 class="department-icon-section-title">

                            アイコン画像

                        </h3>


                        ${
                            safeIconUrl(department)

                                ? `
                                    <div class="department-icon-current-image-info">

                                        <i class="bi bi-check-circle-fill"></i>

                                        現在の画像を使用できます。

                                    </div>
                                `

                                : ""
                        }


                        <label
                            class="department-icon-drop-area"
                            id="orgDynamicDrop"
                            for="orgDynamicFile"
                        >

                            <i class="bi bi-cloud-arrow-up"></i>

                            <strong>

                                クリックして画像を選択

                            </strong>

                            <span>

                                またはドラッグ＆ドロップ

                            </span>

                            <small>

                                JPG・PNG・WebP

                            </small>

                            <small>

                                最大5MB / 縦横4096px以内

                            </small>

                            <input
                                type="file"
                                id="orgDynamicFile"
                                class="visually-hidden"
                                accept="image/jpeg,image/png,image/webp"
                            >

                        </label>


                        <div
                            class="department-icon-file-info"
                            id="orgDynamicFileInfo"
                            hidden
                        >

                            <div class="department-icon-file-symbol">

                                <i class="bi bi-file-earmark-image"></i>

                            </div>

                            <div class="department-icon-file-text">

                                <strong id="orgDynamicFileName"></strong>

                                <span id="orgDynamicFileSize"></span>

                            </div>

                            <button
                                type="button"
                                id="orgDynamicRemoveImage"
                                class="btn btn-sm btn-outline-danger"
                                aria-label="選択した画像を解除"
                            >

                                <i class="bi bi-trash"></i>

                            </button>

                        </div>


                        <p class="department-icon-help">

                            画像はアイコンの表示領域に合わせて
                            トリミングされます。

                        </p>

                    </div>


                    <!-- 初期化 -->

                    <button
                        type="button"
                        id="orgDynamicResetIcon"
                        class="btn btn-outline-secondary mt-3"
                    >

                        <i class="bi bi-arrow-counterclockwise"></i>

                        デフォルトに戻す

                    </button>

                `;


                /* カラーボタン設定 */

                body.querySelectorAll(

                    "[data-icon-color]"

                ).forEach(button => {

                    const value = safeColor(

                        button.dataset.iconColor

                    );

                    button.style.setProperty(

                        "--swatch-color",

                        value

                    );

                    button.style.backgroundColor = value;

                });


                iconPreview();

            }


            /* モーダルサイズ調整 */

            shell.querySelector(

                ".modal-dialog"

            ).classList.toggle(

                "modal-lg",

                actionName === "update_icon"

            );


            /* モーダル表示 */

            modal = bootstrap.Modal.getOrCreateInstance(

                shell

            );

            modal.show();

        } catch (exception) {

            error(exception.message);

        } finally {

            opening = false;

        }

    }


    /* =====================================
       アイコン選択イベント
    ===================================== */

    shell.addEventListener("click", event => {

        if (busy) return;


        const button = event.target.closest(

            "[data-icon-name], [data-icon-color]"

        );


        if (button) {

            if (

                button.dataset.iconName &&

                icons.includes(button.dataset.iconName)

            ) {

                icon = button.dataset.iconName;

            }


            if (button.dataset.iconColor) {

                color = safeColor(

                    button.dataset.iconColor

                );

            }


            iconPreview();

            return;

        }


        /* 画像解除 */

        if (

            event.target.closest(

                "#orgDynamicRemoveImage"

            )

        ) {

            resetFile();

            modalError("");

            iconPreview();

        }


        /* デフォルトに戻す */

        if (

            event.target.closest(

                "#orgDynamicResetIcon"

            )

        ) {

            mode = "default";

            icon = "diagram-3-fill";

            color = "#5085c5";

            resetFile();

            modalError("");

            iconPreview();

        }

    });


    /* =====================================
       入力変更イベント
    ===================================== */

    shell.addEventListener("change", event => {

        if (busy) return;


        /* アイコン種類 */

        if (

            event.target.name === "orgDynamicMode"

        ) {

            mode = event.target.value;

            modalError("");

            iconPreview();

        }


        /* ファイル選択 */

        if (

            event.target.id === "orgDynamicFile"

        ) {

            pickFile(

                event.target.files[0]

            );

        }


        /* メンバー選択人数 */

        if (

            event.target.name === "orgDynamicUser"

        ) {

            const count = shell.querySelectorAll(

                '[name="orgDynamicUser"]:checked'

            ).length;


            text(

                "orgDynamicSelectedCount",

                count

            );

        }

    });


    /* =====================================
       リアルタイム入力イベント
    ===================================== */

    shell.addEventListener("input", event => {


        /* カスタムカラー */

        if (

            event.target.id === "orgDynamicColor"

        ) {

            color = safeColor(

                event.target.value

            );

            iconPreview();

        }


        /* メンバー検索 */

        if (

            event.target.id === "orgDynamicUserSearch"

        ) {

            const keyword = norm(

                event.target.value

            );


            shell.querySelectorAll(

                "[data-search]"

            ).forEach(element => {

                visible(

                    element,

                    element.dataset.search.includes(

                        keyword

                    )

                );

            });

        }


        /* 部門名文字数 */

        if (

            event.target.id === "orgDynamicName"

        ) {

            text(

                "orgDynamicNameCount",

                Array.from(event.target.value).length

            );

        }


        /* 部門説明文字数 */

        if (

            event.target.id === "orgDynamicDescription"

        ) {

            text(

                "orgDynamicDescriptionCount",

                Array.from(event.target.value).length

            );

        }

    });


    /* =====================================
       ドラッグ＆ドロップ
    ===================================== */

    shell.addEventListener("dragover", event => {

        const dropArea = event.target.closest(

            "#orgDynamicDrop"

        );

        if (!dropArea) return;

        event.preventDefault();

        if (busy) return;

        dropArea.classList.add(

            "is-dragover"

        );

    });


    shell.addEventListener("dragleave", event => {

        const dropArea = event.target.closest(

            "#orgDynamicDrop"

        );

        if (!dropArea) return;

        if (

            event.relatedTarget &&

            dropArea.contains(event.relatedTarget)

        ) {

            return;

        }

        dropArea.classList.remove(

            "is-dragover"

        );

    });


    shell.addEventListener("drop", event => {

        const dropArea = event.target.closest(

            "#orgDynamicDrop"

        );

        if (!dropArea) return;

        event.preventDefault();

        dropArea.classList.remove(

            "is-dragover"

        );

        if (busy) return;

        pickFile(

            event.dataTransfer.files[0]

        );

    });


    /* =====================================
       保存中のモーダル閉鎖防止
    ===================================== */

    shell.addEventListener(

        "hide.bs.modal",

        event => {

            if (busy) {

                event.preventDefault();

            }

        }

    );


    shell.addEventListener(

        "hidden.bs.modal",

        () => {

            resetFile();

            modalError("");

            target = null;

        }

    );


    /* =====================================
       部門情報保存処理
    ===================================== */

    $("orgDynamicForm").addEventListener(

        "submit",

        async event => {

            event.preventDefault();


            if (

                busy ||

                !canManage(

                    map.get(target?.dept_id)

                )

            ) {

                return;

            }


            let payload = {

                dept_id: Number(target.dept_id)

            };


            modalError("");


            const saveButton = $("orgDynamicSave");

            const originalText = saveButton.textContent;


            try {


                /* 部門情報更新 */

                if (action === "update_department") {

                    payload.dept_name =

                        $("orgDynamicName").value.trim();


                    payload.description =

                        $("orgDynamicDescription").value.trim();


                    if (!payload.dept_name) {

                        throw new Error(

                            "部門名を入力してください。"

                        );

                    }


                    if (

                        Array.from(
                            payload.dept_name
                        ).length > 50

                    ) {

                        throw new Error(

                            "部門名は50文字以内で入力してください。"

                        );

                    }


                    if (

                        Array.from(
                            payload.description
                        ).length > 300

                    ) {

                        throw new Error(

                            "部門の説明は300文字以内で入力してください。"

                        );

                    }

                }


                /* 管理者変更 */

                if (action === "change_leader") {

                    const leaderId = id(

                        $("orgDynamicLeader").value

                    );


                    if (!leaderId) {

                        throw new Error(

                            "新しい管理者を選択してください。"

                        );

                    }


                    if (leaderId === target.leader_id) {

                        throw new Error(

                            "現在とは異なる管理者を選択してください。"

                        );

                    }


                    payload.leader_id = Number(

                        leaderId

                    );

                }


                /* メンバー追加 */

                if (action === "add_members") {

                    payload.user_ids = [

                        ...shell.querySelectorAll(

                            '[name="orgDynamicUser"]:checked'

                        )

                    ].map(input =>

                        Number(input.value)

                    );


                    if (

                        !payload.user_ids.length ||

                        payload.user_ids.length > 100

                    ) {

                        throw new Error(

                            "追加するメンバーを1〜100名選択してください。"

                        );

                    }

                }


                /* メンバー削除 */

                if (action === "remove_member") {

                    payload.user_id = Number(

                        $("orgDynamicRemove").value

                    );

                }


                /* アイコン変更 */

                if (action === "update_icon") {


                    if (

                        mode === "image" &&

                        !file &&

                        !safeIconUrl(target)

                    ) {

                        throw new Error(

                            "アイコン画像を選択してください。"

                        );

                    }


                    /* 新しい画像を送信する場合 */

                    if (

                        mode === "image" && file

                    ) {

                        payload = new FormData();

                        payload.set(

                            "dept_id",

                            target.dept_id

                        );

                        payload.set(

                            "icon_type",

                            mode

                        );

                        payload.set(

                            "icon_name",

                            icon

                        );

                        payload.set(

                            "icon_color",

                            color

                        );

                        payload.set(

                            "icon_file",

                            file

                        );


                    /* デフォルト・プリセット・既存画像 */

                    } else {

                        payload.icon_type = mode;

                        payload.icon_name = icon;

                        payload.icon_color = color;

                    }

                }


                /* 保存開始 */

                busy = true;

                saveButton.disabled = true;

                saveButton.innerHTML = `

                    <span
                        class="spinner-border spinner-border-sm"
                        aria-hidden="true"
                    ></span>

                    保存中...

                `;


                /* フォーム操作を一時停止 */

                const controls = [

                    ...shell.querySelectorAll(

                        "input, select, textarea, button"

                    )

                ];


                const previousDisabled = controls.map(

                    element => element.disabled

                );


                controls.forEach(element => {

                    element.disabled = true;

                });


                try {

                    const result = await request(

                        action,

                        payload

                    );


                    busy = false;

                    modal.hide();


                    /* 最新の組織図を取得 */

                    await load();


                    success(

                        result.message ||

                        "正常に保存しました。"

                    );

                } finally {

                    controls.forEach((element, index) => {

                        element.disabled =

                            previousDisabled[index];

                    });

                }

            } catch (exception) {

                console.error(exception);

                modalError(exception.message);

            } finally {

                busy = false;

                saveButton.disabled = false;

                saveButton.textContent = originalText;

            }

        }

    );


    /* =====================================
       組織図カードクリック
    ===================================== */

    tree.addEventListener("click", event => {

        const button = event.target.closest(

            "[data-department-id], [data-belongs-to]"

        );

        if (!button) return;


        select(

            button.dataset.departmentId ||

            button.dataset.belongsTo

        );

    });


    /* =====================================
       部門詳細ヘッダー編集ボタン
    ===================================== */

    $("editDepartmentButton")?.addEventListener(

        "click",

        () => {

            open("update_department");

        }

    );


    /* =====================================
       部門詳細内のボタン操作
    ===================================== */

    detailContent?.addEventListener(

        "click",

        event => {

            const button = event.target.closest(

                "[data-org-action], [data-select-dept]"

            );

            if (!button) return;


            /* 下位部門選択 */

            if (button.dataset.selectDept) {

                select(

                    button.dataset.selectDept

                );

                return;

            }


            /* 編集処理 */

            open(

                button.dataset.orgAction,

                button.dataset.user

            );

        }

    );


    /* =====================================
       部門詳細メンバー検索
    ===================================== */

    detailContent?.addEventListener(

        "input",

        event => {

            if (

                event.target.id !==
                "orgDynamicMemberSearch"

            ) {

                return;

            }


            const keyword = norm(

                event.target.value

            );


            let matchCount = 0;


            detailContent.querySelectorAll(

                "[data-search]"

            ).forEach(element => {

                const match =

                    element.dataset.search.includes(

                        keyword

                    );


                visible(

                    element,

                    match

                );


                if (match) {

                    matchCount++;

                }

            });


            visible(

                $("orgDynamicMemberNoResults"),

                Boolean(keyword) && matchCount === 0

            );

        }

    );


    /* =====================================
       組織図検索
    ===================================== */

    $("orgSearch")?.addEventListener(

        "input",

        filter

    );


    /* =====================================
       表示階層切り替え
    ===================================== */

    $("orgLevel")?.addEventListener(

        "change",

        filter

    );


    /* =====================================
       再読み込み
    ===================================== */

    $("orgRetryButton")?.addEventListener(

        "click",

        load

    );


    /* =====================================
       外部から利用する関数
    ===================================== */

    window.TasfinaOrganization = {

        reload: load,

        selectDepartment: select

    };


    /* =====================================
       部門更新イベント
    ===================================== */

    document.addEventListener(

        "tasfina:department-updated",

        load

    );


    /* =====================================
       ブラウザの戻る操作
    ===================================== */

    window.addEventListener(

        "pageshow",

        event => {

            if (event.persisted) {

                load();

            }

        }

    );


    /* =====================================
       初期表示
    ===================================== */

    visible(

        detailContent,

        false

    );


    visible(

        detailEmpty,

        true

    );


    load();

});