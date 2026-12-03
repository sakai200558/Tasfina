
/* ========================================
   Tasfina 組織図画面専用JavaScript
   データベース連携・多階層対応版
======================================== */

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================
       API設定
    ===================================== */

    const API_URL = "../../backend/department_api.php";

    /* =====================================
       HTML要素取得
    ===================================== */

    const get = id => document.getElementById(id);

    const treeElement = get("organizationTree");
    const searchInput = get("orgSearch");
    const levelSelect = get("orgLevel");

    const groupInfo = get("orgGroupInfo");
    const groupName = get("orgGroupName");
    const departmentCount = get("orgDepartmentCount");
    const memberCount = get("orgMemberCount");

    const loadingElement = get("orgLoading");
    const errorElement = get("orgError");
    const emptyElement = get("orgEmpty");
    const noResults = get("orgNoResults");

    const detailEmpty = get("orgDetailEmpty");
    const detailContent = get("orgDetailContent");

    const editMemberButton = get("editMemberButton");
    const memberShiftLink = get("memberShiftLink");

    /* =====================================
       状態管理
    ===================================== */

    let currentUserId = null;

    let group = null;

    let departments = [];

    let departmentMap = new Map();

    let memberMap = new Map();

    let childrenMap = new Map();

    let rootDepartments = [];

    let selectedMemberId = null;

    let selectedDepartmentId = null;

    let isLoading = false;

    let isLoaded = false;

    /* =====================================
       部門カラー設定
    ===================================== */

    const departmentColors = [
        "org-color-0",
        "org-color-1",
        "org-color-2",
        "org-color-3",
        "org-color-4",
        "org-color-5"
    ];

    /* =====================================
       共通関数
    ===================================== */

    function escapeHtml(value) {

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

    }

    function normalizeId(value) {

        if (
            value === null ||
            value === undefined ||
            value === ""
        ) {
            return null;
        }

        const id = Number(value);

        return Number.isSafeInteger(id) && id > 0
            ? String(id)
            : null;

    }

    function normalizeText(value) {

        return String(value ?? "")
            .normalize("NFKC")
            .trim()
            .toLocaleLowerCase("ja");

    }

    function setText(id, value) {

        const element = get(id);

        if (element) {

            element.textContent =
                value === null ||
                value === undefined ||
                value === ""
                    ? "—"
                    : String(value);

        }

    }

    function setHidden(element, hidden) {

        if (element) {
            element.hidden = hidden;
        }

    }

    /* =====================================
       エラー表示
    ===================================== */

    function showError(message) {

        if (!errorElement) {
            console.error(message);
            return;
        }

        errorElement.textContent = message;

        setHidden(errorElement, false);

    }

    function clearError() {

        if (!errorElement) {
            return;
        }

        errorElement.textContent = "";

        setHidden(errorElement, true);

    }

    /* =====================================
       読み込み状態
    ===================================== */

    function setLoading(loading) {

        isLoading = loading;

        setHidden(loadingElement, !loading);

        if (searchInput) {
            searchInput.disabled = loading;
        }

        if (levelSelect) {
            levelSelect.disabled = loading;
        }

        if (loading) {

            setHidden(emptyElement, true);

            setHidden(noResults, true);

        }

    }

    /* =====================================
       API通信
    ===================================== */

    async function requestOrganization() {

        const url = new URL(
            API_URL,
            window.location.href
        );

        url.searchParams.set(
            "action",
            "organization"
        );

        const response = await fetch(
            url.toString(),
            {
                method: "GET",

                credentials: "same-origin",

                cache: "no-store",

                headers: {
                    "Accept": "application/json"
                }
            }
        );

        if (response.status === 401) {

            window.location.href = "login.html";

            throw new Error(
                "ログインが必要です。"
            );

        }

        let data;

        try {

            data = await response.json();

        } catch (error) {

            throw new Error(
                "サーバーから正常なJSONデータを取得できませんでした。"
            );

        }

        if (!response.ok || data.success !== true) {

            throw new Error(
                data.message ||
                "組織図データの取得に失敗しました。"
            );

        }

        if (!Array.isArray(data.departments)) {

            throw new Error(
                "部門データの形式が正しくありません。"
            );

        }

        return data;

    }

    /* =====================================
       メンバー情報の登録
    ===================================== */

    function registerMember(rawMember) {

        const id = normalizeId(
            rawMember.user_id
        );

        if (!id) {
            return null;
        }

        const existing = memberMap.get(id);

        const member = {

            id: id,

            name:
                rawMember.display_name ||
                existing?.name ||
                "名称未設定",

            reading:
                rawMember.reading ??
                existing?.reading ??
                null,

            jobTitle:
                rawMember.job_title ??
                existing?.jobTitle ??
                null,

            email:
                rawMember.email ??
                existing?.email ??
                null,

            employeeId:
                rawMember.employee_id ??
                existing?.employeeId ??
                null,

            departmentIds:
                existing?.departmentIds ||
                new Set()

        };

        memberMap.set(id, member);

        return member;

    }

    /* =====================================
       APIデータの整理
    ===================================== */

    function prepareOrganization(data) {

        currentUserId = normalizeId(
            data.current_user_id
        );

        group = data.group || null;

        departments = [];

        departmentMap = new Map();

        memberMap = new Map();

        childrenMap = new Map();

        rootDepartments = [];

        /* ---------------------------------
           部門データを整理
        --------------------------------- */

        data.departments.forEach(rawDepartment => {

            const id = normalizeId(
                rawDepartment.dept_id
            );

            if (!id || departmentMap.has(id)) {
                return;
            }

            const name = String(
                rawDepartment.dept_name ?? ""
            ).trim();

            // 部門名のない初期データは表示しない
            if (!name) {
                return;
            }

            const department = {

                id: id,

                groupId: normalizeId(
                    rawDepartment.group_id
                ),

                name: name,

                description:
                    rawDepartment.description || "",

                parentId: normalizeId(
                    rawDepartment.parent_dept_id
                ),

                leaderId: normalizeId(
                    rawDepartment.leader_id
                ),

                leaderName:
                    rawDepartment.leader_name || null,

                createdAt:
                    rawDepartment.created_at || null,

                memberIds: [],

                memberCount: 0

            };

            /* ---------------------------------
               所属メンバーを登録
            --------------------------------- */

            const rawMembers = Array.isArray(
                rawDepartment.members
            )
                ? rawDepartment.members
                : [];

            const uniqueMemberIds = new Set();

            rawMembers.forEach(rawMember => {

                const member = registerMember(
                    rawMember
                );

                if (!member) {
                    return;
                }

                member.departmentIds.add(id);

                uniqueMemberIds.add(member.id);

            });

            department.memberIds = [
                ...uniqueMemberIds
            ];

            /* ---------------------------------
               部門管理者を登録
            --------------------------------- */

            if (department.leaderId) {

                const leader = registerMember({

                    user_id: department.leaderId,

                    display_name:
                        department.leaderName ||
                        memberMap.get(
                            department.leaderId
                        )?.name ||
                        "名称未設定"

                });

                if (leader) {

                    leader.departmentIds.add(id);

                }

            }

            department.memberCount =
                department.memberIds.length;

            departments.push(department);

            departmentMap.set(
                department.id,
                department
            );

        });

        /* ---------------------------------
           親子関係を構築
        --------------------------------- */

        buildDepartmentHierarchy();

    }

    /* =====================================
       循環参照チェック

       A部門 → B部門 → A部門などの
       不正な親子関係による無限ループを防止
    ===================================== */

    function hasCircularParent(department) {

        const visited = new Set([
            department.id
        ]);

        let parentId = department.parentId;

        while (parentId) {

            if (visited.has(parentId)) {
                return true;
            }

            visited.add(parentId);

            const parent =
                departmentMap.get(parentId);

            if (!parent) {
                return false;
            }

            parentId = parent.parentId;

        }

        return false;

    }

    /* =====================================
       部門の階層構築
    ===================================== */

    function buildDepartmentHierarchy() {

        childrenMap = new Map();

        rootDepartments = [];

        departments.forEach(department => {

            const parentId = department.parentId;

            const validParent =

                parentId !== null &&

                parentId !== department.id &&

                departmentMap.has(parentId) &&

                !hasCircularParent(department);

            if (!validParent) {

                rootDepartments.push(
                    department
                );

                return;

            }

            if (!childrenMap.has(parentId)) {

                childrenMap.set(
                    parentId,
                    []
                );

            }

            childrenMap.get(parentId)
                .push(department);

        });

    }

    /* =====================================
       グループ情報表示
    ===================================== */

    function renderGroupInfo() {

        const name =
            group?.group_name ||
            "所属グループ未設定";

        if (groupName) {

            groupName.textContent = name;

        }

        if (departmentCount) {

            departmentCount.textContent =
                departments.length;

        }

        if (memberCount) {

            const uniqueMembers = new Set();

            departments.forEach(department => {

                department.memberIds.forEach(id => {

                    uniqueMembers.add(id);

                });

            });

            memberCount.textContent =
                uniqueMembers.size;

        }

        setHidden(groupInfo, false);

    }

    /* =====================================
       グループカード作成
    ===================================== */

    function createRootCard() {

        const name =
            group?.group_name ||
            "所属グループ未設定";

        const ownerId = normalizeId(
            group?.owner_id
        );

        const owner = ownerId
            ? memberMap.get(ownerId)
            : null;

        const ownerName = owner
            ? owner.name
            : "グループ";

        const memberAttribute = owner
            ? `data-member-id="${escapeHtml(owner.id)}"`
            : "";

        const selectedClass =

            owner &&
            selectedMemberId === owner.id &&
            selectedDepartmentId === null

                ? "is-selected"
                : "";

        const disabledAttribute = owner
            ? ""
            : "disabled";

        return `
            <div class="org-tree-root">

                <button
                    type="button"
                    class="org-card org-root-card ${selectedClass}"
                    ${memberAttribute}
                    ${disabledAttribute}
                >

                    <div class="org-card-header">
                        <i class="bi bi-building"></i>
                        ${escapeHtml(name)}
                    </div>

                    <div class="org-card-body">

                        <div class="org-card-avatar">
                            <i class="bi bi-people-fill"></i>
                        </div>

                        <div class="org-card-person">

                            <strong>
                                ${escapeHtml(ownerName)}
                            </strong>

                            <small>
                                ${owner
                                    ? "グループ作成者"
                                    : "組織の最上位"}
                            </small>

                        </div>

                    </div>

                </button>

            </div>
        `;

    }

    /* =====================================
       部門カード作成
    ===================================== */

    function createDepartmentCard(
        department,
        isRoot
    ) {

        const leader = department.leaderId
            ? memberMap.get(department.leaderId)
            : null;

        const leaderName =
            department.leaderName ||
            leader?.name ||
            "管理者未設定";

        const cardType = isRoot
            ? "org-department-card"
            : "org-team-card org-child-card";

        const managerClass = leader
            ? ""
            : "org-manager-unassigned";

        const selectedClass =

            selectedDepartmentId === department.id &&
            selectedMemberId !== null &&
            selectedMemberId === department.leaderId

                ? "is-selected"
                : "";

        const memberAttribute = leader
            ? `data-member-id="${escapeHtml(leader.id)}"`
            : "";

        const descriptionHtml =
            department.description

                ? `
                    <div class="org-card-description">
                        ${escapeHtml(department.description)}
                    </div>
                `

                : "";

        return `
            <button
                type="button"
                class="org-card ${cardType} ${selectedClass}"
                data-department-id="${escapeHtml(department.id)}"
                ${memberAttribute}
            >

                <div class="org-card-header">
                    <i class="bi bi-diagram-3-fill"></i>
                    ${escapeHtml(department.name)}
                </div>

                <div class="org-card-body">

                    <div class="org-card-avatar">
                        <i class="bi bi-person-fill"></i>
                    </div>

                    <div class="org-card-person">

                        <strong class="${managerClass}">
                            ${escapeHtml(leaderName)}
                        </strong>

                        <small>
                            部門管理者
                        </small>

                    </div>

                    <span class="org-card-count">

                        <i class="bi bi-people-fill"></i>

                        ${department.memberCount}名

                    </span>

                </div>

                ${descriptionHtml}

            </button>
        `;

    }

    /* =====================================
       メンバーカード作成
    ===================================== */

    function createMemberCard(
        member,
        department
    ) {

        const isManager =
            department.leaderId === member.id;

        const isSelected =

            selectedMemberId === member.id &&

            selectedDepartmentId === department.id;

        const managerClass = isManager
            ? "is-manager"
            : "";

        const selectedClass = isSelected
            ? "is-selected"
            : "";

        const role = isManager
            ? "部門管理者"
            : "メンバー";

        const badgeHtml = isManager
            ? `
                <span class="org-manager-badge">
                    <i class="bi bi-star-fill"></i>
                    管理者
                </span>
            `
            : "";

        const subtitle =
            member.jobTitle || role;

        return `
            <button
                type="button"
                class="org-member-card ${managerClass} ${selectedClass}"
                data-member-id="${escapeHtml(member.id)}"
                data-belongs-to="${escapeHtml(department.id)}"
            >

                <div class="org-member-avatar">
                    <i class="bi bi-person-fill"></i>
                </div>

                <div class="org-member-text">

                    <strong class="org-member-name">
                        ${escapeHtml(member.name)}
                    </strong>

                    <small class="org-member-role">
                        ${escapeHtml(subtitle)}
                    </small>

                </div>

                ${badgeHtml}

            </button>
        `;

    }

    /* =====================================
       所属メンバー一覧作成
    ===================================== */

    function createMemberList(department) {

        const members = department.memberIds

            .map(id => memberMap.get(id))

            .filter(Boolean)

            .sort((a, b) => {

                // 管理者を先頭に表示
                const aManager =
                    a.id === department.leaderId;

                const bManager =
                    b.id === department.leaderId;

                if (aManager !== bManager) {

                    return aManager ? -1 : 1;

                }

                return a.name.localeCompare(
                    b.name,
                    "ja"
                );

            });

        const membersHtml = members.length > 0

            ? members.map(member =>

                createMemberCard(
                    member,
                    department
                )

            ).join("")

            : `
                <p class="org-members-empty">
                    所属メンバーがいません。
                </p>
            `;

        return `
            <div class="org-members">

                <div class="org-members-title">

                    <span>
                        <i class="bi bi-people-fill"></i>
                        所属メンバー
                    </span>

                    <span>
                        ${members.length}名
                    </span>

                </div>

                ${membersHtml}

            </div>
        `;

    }

    /* =====================================
       部門の再帰描画

       親部門
         └ 子部門
              └ 孫部門

       のような階層に対応
    ===================================== */

    function renderDepartment(
        department,
        colorClass,
        depth = 0,
        visited = new Set()
    ) {

        if (visited.has(department.id)) {
            return "";
        }

        const nextVisited = new Set(visited);

        nextVisited.add(department.id);

        const isRoot = depth === 0;

        const children =
            childrenMap.get(department.id) || [];

        const childrenHtml = children

            .map(child =>

                renderDepartment(
                    child,
                    colorClass,
                    depth + 1,
                    nextVisited
                )

            )

            .join("");

        const wrapperClass = isRoot

            ? `org-branch ${colorClass}`

            : "org-team-item org-child-item";

        const childContainer = childrenHtml

            ? `
                <div class="org-teams org-child-departments">
                    ${childrenHtml}
                </div>
            `

            : "";

        return `
            <div
                class="${wrapperClass}"
                data-department="${escapeHtml(department.id)}"
            >

                ${createDepartmentCard(
                    department,
                    isRoot
                )}

                ${createMemberList(department)}

                ${childContainer}

            </div>
        `;

    }

    /* =====================================
       組織図全体の描画
    ===================================== */

    function renderOrganization() {

        if (!treeElement) {
            return;
        }

        treeElement.innerHTML = "";

        if (!group && departments.length === 0) {

            setHidden(emptyElement, false);

            setHidden(noResults, true);

            return;

        }

        const rootHtml = createRootCard();

        if (departments.length === 0) {

            treeElement.innerHTML = rootHtml;

            setHidden(emptyElement, false);

            setHidden(noResults, true);

            return;

        }

        setHidden(emptyElement, true);

        const branchesHtml = rootDepartments

            .map((department, index) => {

                const colorClass =
                    departmentColors[
                        index % departmentColors.length
                    ];

                return renderDepartment(
                    department,
                    colorClass
                );

            })

            .join("");

        treeElement.innerHTML = `
            ${rootHtml}

            <div class="org-tree-branches">
                ${branchesHtml}
            </div>
        `;

        applyFilters();

        updateSelectedCards();

    }

    /* =====================================
       メンバー詳細の初期化
    ===================================== */

    function clearMemberDetail() {

        selectedMemberId = null;

        selectedDepartmentId = null;

        setHidden(detailEmpty, false);

        setHidden(detailContent, true);

        if (editMemberButton) {

            editMemberButton.disabled = true;

            delete editMemberButton.dataset.memberId;

        }

        if (memberShiftLink) {

            memberShiftLink.classList.add(
                "disabled"
            );

            memberShiftLink.setAttribute(
                "aria-disabled",
                "true"
            );

            memberShiftLink.removeAttribute(
                "href"
            );

            memberShiftLink.setAttribute(
                "tabindex",
                "-1"
            );

        }

        updateSelectedCards();

    }

    /* =====================================
       所属部門名の取得
    ===================================== */

    function getMemberDepartments(member) {

        const names = [

            ...member.departmentIds

        ].map(id =>

            departmentMap.get(id)?.name

        ).filter(Boolean);

        return names.length > 0

            ? [...new Set(names)].join("、")

            : "所属部門なし";

    }

    /* =====================================
       メンバーの役割取得

       システム全体の権限ではなく、
       選択された部門内での役割を表示する
    ===================================== */

    function getMemberRole(
        member,
        departmentId
    ) {

        if (departmentId) {

            const department =
                departmentMap.get(departmentId);

            if (department?.leaderId === member.id) {

                return "部門管理者";

            }

            return "メンバー";

        }

        const ownerId = normalizeId(
            group?.owner_id
        );

        if (ownerId === member.id) {

            return "グループ作成者";

        }

        const isManager = departments.some(

            department =>
                department.leaderId === member.id

        );

        return isManager
            ? "部門管理者"
            : "メンバー";

    }

    /* =====================================
       未連携のシフト・スコア表示
    ===================================== */

    function renderUnavailableData() {

        const shiftList = get(
            "detailShiftList"
        );

        if (shiftList) {

            shiftList.innerHTML = `
                <p class="org-unavailable">
                    シフト情報は未取得です。
                </p>
            `;

        }

        setText(
            "detailScore",
            "—"
        );

        const scoreElement = get(
            "detailScore"
        );

        scoreElement?.closest(
            ".org-score-value"
        )?.classList.add(
            "is-unavailable"
        );

        const changeElement = get(
            "detailScoreChange"
        );

        if (changeElement) {

            changeElement.classList.remove(
                "increase",
                "decrease"
            );

            changeElement.classList.add(
                "is-unavailable"
            );

            changeElement.innerHTML = `
                <span>未取得</span>
                <small>（前月比）</small>
            `;

        }

    }

    /* =====================================
       メンバー詳細表示
    ===================================== */

    function showMemberDetail(
        memberId,
        departmentId = null
    ) {

        const id = normalizeId(memberId);

        const member = memberMap.get(id);

        if (!member) {

            clearMemberDetail();

            return;

        }

        selectedMemberId = id;

        selectedDepartmentId = normalizeId(
            departmentId
        );

        setHidden(detailEmpty, true);

        setHidden(detailContent, false);

        /* ---------------------------------
           基本情報
        --------------------------------- */

        setText(
            "detailName",
            member.name
        );

        setText(
            "detailReading",
            member.reading || "ふりがな未取得"
        );

        setText(
            "detailDepartment",
            getMemberDepartments(member)
        );

        setText(
            "detailRole",
            getMemberRole(
                member,
                selectedDepartmentId
            )
        );

        setText(
            "detailJobTitle",
            member.jobTitle || "未設定・未取得"
        );

        setText(
            "detailEmployeeId",
            member.employeeId || "未取得"
        );

        setText(
            "detailEmail",
            member.email || "未取得"
        );

        // ユーザーID表示欄がある場合
        setText(
            "detailUserId",
            member.id
        );

        /* ---------------------------------
           シフト・負担スコア
        --------------------------------- */

        renderUnavailableData();

        /* ---------------------------------
           編集ボタン

           他ユーザーのプロフィール編集は
           バックエンドの権限確認が必要なため
           現時点では自分自身のみ有効
        --------------------------------- */

        if (editMemberButton) {

            const canEdit =
                member.id === currentUserId;

            editMemberButton.disabled = !canEdit;

            if (canEdit) {

                editMemberButton.dataset.memberId =
                    member.id;

                editMemberButton.title =
                    "自分のプロフィールを編集";

            } else {

                delete editMemberButton.dataset.memberId;

                editMemberButton.title =
                    "他のユーザーの編集は未対応です。";

            }

        }

        /* ---------------------------------
           シフト詳細へのリンク

           他ユーザーのシフトを表示する機能は
           未確認のため無効化
        --------------------------------- */

        if (memberShiftLink) {

            const isCurrentUser =
                member.id === currentUserId;

            memberShiftLink.classList.toggle(
                "disabled",
                !isCurrentUser
            );

            memberShiftLink.setAttribute(
                "aria-disabled",
                String(!isCurrentUser)
            );

            if (isCurrentUser) {

                memberShiftLink.href = "shifts.html";

                memberShiftLink.removeAttribute(
                    "tabindex"
                );

            } else {

                memberShiftLink.removeAttribute(
                    "href"
                );

                memberShiftLink.setAttribute(
                    "tabindex",
                    "-1"
                );

            }

        }

        updateSelectedCards();

    }

    /* =====================================
       選択カードの強調表示
    ===================================== */

    function updateSelectedCards() {

        if (!treeElement) {
            return;
        }

        const cards = treeElement.querySelectorAll(

            ".org-card, .org-member-card"

        );

        cards.forEach(card => {

            const memberId = normalizeId(
                card.dataset.memberId
            );

            const departmentId = normalizeId(

                card.dataset.departmentId ||

                card.dataset.belongsTo

            );

            const isSelected =

                selectedMemberId !== null &&

                memberId === selectedMemberId &&

                departmentId === selectedDepartmentId;

            card.classList.toggle(
                "is-selected",
                isSelected
            );

        });

    }

    /* =====================================
       部門詳細モーダル表示
    ===================================== */

    async function showDepartmentDetail(
        departmentId
    ) {

        const id = normalizeId(departmentId);

        if (!id || !departmentMap.has(id)) {
            return;
        }

        const modalController =
            window.TasfinaDepartmentDetail;

        if (
            !modalController ||
            typeof modalController.open !== "function"
        ) {

            showError(
                "部門詳細モーダルを読み込めませんでした。"
            );

            return;

        }

        try {

            await modalController.open(id);

        } catch (error) {

            console.error(
                "部門詳細表示エラー:",
                error
            );

            showError(
                "部門詳細の表示に失敗しました。"
            );

        }

    }

    /* =====================================
       部門検索用テキスト
    ===================================== */

    function getDepartmentSearchText(
        department
    ) {

        const leader = department.leaderId
            ? memberMap.get(department.leaderId)
            : null;

        return normalizeText([

            department.name,

            department.description,

            department.leaderName,

            leader?.name,

            leader?.reading,

            leader?.jobTitle

        ].join(" "));

    }

    /* =====================================
       メンバー検索用テキスト
    ===================================== */

    function getMemberSearchText(member) {

        return normalizeText([

            member.name,

            member.reading,

            member.jobTitle,

            member.email

        ].join(" "));

    }

    /* =====================================
       検索・階層フィルター
    ===================================== */

    function applyFilters() {

        if (!treeElement) {
            return;
        }

        const keyword = normalizeText(
            searchInput?.value
        );

        const departmentOnly =
            levelSelect?.value === "department";

        const isSearching =
            keyword !== "";

        treeElement.classList.toggle(
            "department-only",
            departmentOnly
        );

        /* ---------------------------------
           既存の検索状態を解除
        --------------------------------- */

        treeElement.querySelectorAll(

            ".search-match, .search-hidden"

        ).forEach(element => {

            element.classList.remove(
                "search-match",
                "search-hidden"
            );

        });

        /* ---------------------------------
           グループ名検索
        --------------------------------- */

        const rootCard = treeElement.querySelector(
            ".org-root-card"
        );

        const owner = memberMap.get(

            normalizeId(group?.owner_id)

        );

        const rootText = normalizeText([

            group?.group_name,

            owner?.name

        ].join(" "));

        const rootMatches =

            Boolean(rootCard) &&

            isSearching &&

            rootText.includes(keyword);

        if (rootCard) {

            rootCard.classList.toggle(
                "search-match",
                rootMatches
            );

        }

        /* ---------------------------------
           部門・メンバーの再帰検索
        --------------------------------- */

        function filterDepartment(
            department,
            ancestorMatches = false,
            depth = 0
        ) {

            const wrapper = treeElement.querySelector(

                `[data-department="${department.id}"]`

            );

            if (!wrapper) {
                return false;
            }

            const card = wrapper.querySelector(

                ":scope > .org-card"

            );

            const departmentMatches =

                isSearching &&

                getDepartmentSearchText(
                    department
                ).includes(keyword);

            if (card) {

                card.classList.toggle(
                    "search-match",
                    departmentMatches
                );

            }

            const memberList = wrapper.querySelector(

                ":scope > .org-members"

            );

            let memberMatches = false;

            if (memberList) {

                const memberCards =
                    memberList.querySelectorAll(

                        ".org-member-card"

                    );

                memberCards.forEach(memberCard => {

                    const member = memberMap.get(

                        normalizeId(
                            memberCard.dataset.memberId
                        )

                    );

                    const matches =

                        Boolean(member) &&

                        isSearching &&

                        getMemberSearchText(
                            member
                        ).includes(keyword);

                    if (matches) {

                        memberMatches = true;

                    }

                    memberCard.classList.toggle(

                        "search-match",

                        matches

                    );

                    const showMember =

                        !isSearching ||

                        rootMatches ||

                        ancestorMatches ||

                        departmentMatches ||

                        matches;

                    memberCard.classList.toggle(

                        "search-hidden",

                        !showMember

                    );

                });

                memberList.classList.toggle(

                    "search-hidden",

                    isSearching &&

                    !rootMatches &&

                    !ancestorMatches &&

                    !departmentMatches &&

                    !memberMatches

                );

            }

            /* -----------------------------
               子部門を検索
            ----------------------------- */

            let childMatches = false;

            const children =

                childrenMap.get(department.id) || [];

            children.forEach(child => {

                const matches = filterDepartment(

                    child,

                    ancestorMatches ||
                    departmentMatches,

                    depth + 1

                );

                if (matches) {

                    childMatches = true;

                }

            });

            const visibleMatch =

                departmentMatches ||

                (!departmentOnly && memberMatches) ||

                (!departmentOnly && childMatches);

            const showDepartment =

                !isSearching ||

                rootMatches ||

                ancestorMatches ||

                visibleMatch;

            wrapper.classList.toggle(

                "search-hidden",

                !showDepartment

            );

            if (departmentOnly && depth > 0) {

                return false;

            }

            return visibleMatch;

        }

        /* ---------------------------------
           最上位部門から検索開始
        --------------------------------- */

        let hasMatch = rootMatches;

        rootDepartments.forEach(department => {

            if (filterDepartment(department)) {

                hasMatch = true;

            }

        });

        /* ---------------------------------
           検索結果なし
        --------------------------------- */

        setHidden(

            noResults,

            !isLoaded ||

            isLoading ||

            !isSearching ||

            hasMatch

        );

        updateBranchLines();

    }

    /* =====================================
       検索後の接続線調整
    ===================================== */

    function updateBranchLines() {

        const branches = [

            ...treeElement.querySelectorAll(

                ".org-tree-branches > .org-branch"

            )

        ];

        branches.forEach(branch => {

            branch.classList.remove(

                "is-first-visible",

                "is-last-visible"

            );

        });

        const visibleBranches = branches.filter(

            branch =>

                !branch.classList.contains(
                    "search-hidden"
                )

        );

        if (visibleBranches.length > 0) {

            visibleBranches[0].classList.add(

                "is-first-visible"

            );

            visibleBranches[
                visibleBranches.length - 1
            ].classList.add(

                "is-last-visible"

            );

        }

        const branchContainer =
            treeElement.querySelector(

                ".org-tree-branches"

            );

        if (branchContainer) {

            branchContainer.hidden =
                visibleBranches.length === 0;

        }

    }

    /* =====================================
       組織図データ取得
    ===================================== */

    async function loadOrganization() {

        if (isLoading) {
            return;
        }

        const previousMemberId =
            selectedMemberId;

        const previousDepartmentId =
            selectedDepartmentId;

        clearError();

        setLoading(true);

        isLoaded = false;

        try {

            const data =
                await requestOrganization();

            prepareOrganization(data);

            isLoaded = true;

            renderGroupInfo();

            renderOrganization();

            /* -----------------------------
               再読み込み時の選択状態復元
            ----------------------------- */

            const previousMember =
                memberMap.get(previousMemberId);

            const validPreviousDepartment =

                previousDepartmentId === null ||

                previousMember?.departmentIds.has(
                    previousDepartmentId
                );

            if (
                previousMember &&
                validPreviousDepartment
            ) {

                showMemberDetail(

                    previousMemberId,

                    previousDepartmentId

                );

            } else {

                clearMemberDetail();

            }

        } catch (error) {

            console.error(

                "組織図データ取得エラー:",

                error

            );

            treeElement.innerHTML = "";

            setHidden(groupInfo, true);

            setHidden(emptyElement, true);

            setHidden(noResults, true);

            clearMemberDetail();

            showError(

                error.message ||

                "組織図データを取得できませんでした。"

            );

        } finally {

            setLoading(false);

            if (isLoaded) {

                applyFilters();

            }

        }

    }

    /* =====================================
       組織カードクリックイベント
    ===================================== */

    treeElement.addEventListener(
        "click",
        event => {

            const card = event.target.closest(

                ".org-card, .org-member-card"

            );

            if (
                !card ||
                !treeElement.contains(card)
            ) {
                return;
            }

            const memberId = normalizeId(
                card.dataset.memberId
            );

            const departmentId = normalizeId(

                card.dataset.departmentId ||

                card.dataset.belongsTo

            );

            /* -----------------------------
               メンバー詳細表示
            ----------------------------- */

            if (memberId) {

                showMemberDetail(

                    memberId,

                    departmentId

                );

            } else if (card.dataset.departmentId) {

                clearMemberDetail();

            }

            /* -----------------------------
               部門カードの場合のみ
               部門詳細モーダルを開く
            ----------------------------- */

            if (card.dataset.departmentId) {

                showDepartmentDetail(

                    card.dataset.departmentId

                );

            }

        }
    );

    /* =====================================
       検索イベント
    ===================================== */

    searchInput?.addEventListener(

        "input",

        applyFilters

    );

    /* =====================================
       表示階層切り替え
    ===================================== */

    levelSelect?.addEventListener(

        "change",

        applyFilters

    );

    /* =====================================
       プロフィール編集
    ===================================== */

    editMemberButton?.addEventListener(

        "click",

        event => {

            const memberId = normalizeId(

                event.currentTarget.dataset.memberId

            );

            if (
                !memberId ||
                memberId !== currentUserId
            ) {
                return;
            }

            window.location.href =
                "profile-edit.html";

        }

    );

    /* =====================================
       シフト詳細リンク
    ===================================== */

    memberShiftLink?.addEventListener(

        "click",

        event => {

            if (

                memberShiftLink.getAttribute(
                    "aria-disabled"
                ) === "true"

            ) {

                event.preventDefault();

            }

        }

    );

    /* =====================================
       部門情報更新後の再読み込み

       今後、部門詳細モーダルから
       呼び出せるように公開
    ===================================== */

    window.TasfinaOrganization = {

        reload: loadOrganization

    };

    document.addEventListener(

        "tasfina:department-updated",

        loadOrganization

    );

    /* =====================================
       ブラウザの戻る操作への対応
    ===================================== */

    window.addEventListener(

        "pageshow",

        event => {

            if (event.persisted) {

                loadOrganization();

            }

        }

    );

    /* =====================================
       初期表示
    ===================================== */

    clearMemberDetail();

    loadOrganization();

});
