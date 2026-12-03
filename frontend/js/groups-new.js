/* ========================================
   Tasfina 部門追加専用JavaScript
======================================== */

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================
       HTML要素の取得
    ===================================== */

    const form =
        document.getElementById("departmentForm");

    if (!form) {
        return;
    }

    const nameInput =
        document.getElementById("departmentName");

    const parentSelect =
        document.getElementById("parentDepartment");

    const descriptionInput =
        document.getElementById("departmentDescription");

    const managerSelect =
        document.getElementById("departmentManager");

    const memberSearch =
        document.getElementById("memberSearch");

    const memberList =
        document.getElementById("memberList");

    const nameCount =
        document.getElementById("nameCount");

    const descriptionCount =
        document.getElementById("descriptionCount");

    const selectedMemberCount =
        document.getElementById("selectedMemberCount");

    const errorArea =
        document.getElementById("departmentError");

    const loadingArea =
        document.getElementById("departmentLoading");

    const submitButton = form.querySelector(
        'button[type="submit"]'
    );


    /* =====================================
       バックエンドAPIのURL
    ===================================== */

    const API_URL =
        "../../backend/bumon_tuika.php";

    const DATA_API_URL =
        "../../backend/department_api.php?action=form_data";


    /* =====================================
       状態管理
    ===================================== */

    let users = [];

    let departments = [];

    let isLoading = false;

    let isSubmitting = false;

    let canCreate = false;

    const originalButtonHTML =
        submitButton.innerHTML;


    /* =====================================
       エラーメッセージ表示
    ===================================== */

    function showError(message) {

        errorArea.textContent = message;

        errorArea.classList.remove("d-none");

    }


    /* =====================================
       エラーメッセージ非表示
    ===================================== */

    function clearError() {

        errorArea.textContent = "";

        errorArea.classList.add("d-none");

    }


    /* =====================================
       入力欄・ボタンの制御
    ===================================== */

    function updateControls() {

        const disabled =
            isLoading ||
            isSubmitting ||
            !canCreate;

        nameInput.disabled = disabled;

        parentSelect.disabled = disabled;

        descriptionInput.disabled = disabled;

        managerSelect.disabled = disabled;

        memberSearch.disabled = disabled;

        submitButton.disabled = disabled;

        memberList.querySelectorAll(
            "input[type='checkbox']"
        ).forEach(checkbox => {

            checkbox.disabled = disabled;

        });

        if (isSubmitting) {

            submitButton.textContent = "登録中...";

        } else {

            submitButton.innerHTML =
                originalButtonHTML;

        }

    }


    /* =====================================
       選択メンバー取得

       動的に生成されたチェックボックスを
       その都度取得する
    ===================================== */

    function getSelectedMembers() {

        return Array.from(
            memberList.querySelectorAll(
                "input[type='checkbox']:checked"
            )
        ).map(checkbox => Number(checkbox.value));

    }


    /* =====================================
       管理者を含めたメンバー取得
    ===================================== */

    function getAllMemberIds() {

        const members = new Set(
            getSelectedMembers()
        );

        if (managerSelect.value !== "") {

            members.add(
                Number(managerSelect.value)
            );

        }

        return Array.from(members);

    }


    /* =====================================
       選択メンバー数更新
    ===================================== */

    function updateSelectedMemberCount() {

        selectedMemberCount.textContent =
            getAllMemberIds().length;

    }


    /* =====================================
       文字数カウント
    ===================================== */

    function updateCharacterCount() {

        nameCount.textContent =
            Array.from(nameInput.value).length;

        descriptionCount.textContent =
            Array.from(descriptionInput.value).length;

    }


    /* =====================================
       JSONレスポンス取得
    ===================================== */

    async function readResponse(response) {

        const responseText =
            await response.text();

        let result;

        try {

            result = JSON.parse(responseText);

        } catch (error) {

            console.error(
                "PHPレスポンス:",
                responseText
            );

            throw new Error(
                "サーバーから正しいJSON形式の応答がありませんでした。"
            );

        }

        if (!response.ok || result.success !== true) {

            throw new Error(

                result.message ||

                result.comment ||

                `処理に失敗しました。（HTTP ${response.status}）`

            );

        }

        return result;

    }


    /* =====================================
       上位部門の選択肢生成
    ===================================== */

    function renderParentDepartments() {

        parentSelect.replaceChildren();

        const rootOption =
            document.createElement("option");

        rootOption.value = "root";

        rootOption.textContent =
            "なし（最上位の部門として作成）";

        parentSelect.appendChild(rootOption);


        departments.forEach(department => {

            const option =
                document.createElement("option");

            option.value =
                String(department.dept_id);

            option.textContent =
                department.dept_name;

            parentSelect.appendChild(option);

        });

    }


    /* =====================================
       管理者の選択肢生成
    ===================================== */

    function renderManagers() {

        managerSelect.replaceChildren();

        const defaultOption =
            document.createElement("option");

        defaultOption.value = "";

        defaultOption.textContent =
            "選択してください";

        managerSelect.appendChild(defaultOption);


        users.forEach(user => {

            const option =
                document.createElement("option");

            option.value =
                String(user.user_id);

            option.textContent =
                user.display_name;

            managerSelect.appendChild(option);

        });

    }


    /* =====================================
       メンバー一覧生成
    ===================================== */

    function renderMembers() {

        memberList.replaceChildren();


        /* =================================
           ユーザーが存在しない場合
        ================================= */

        if (users.length === 0) {

            const message =
                document.createElement("div");

            message.className =
                "p-3 text-secondary small";

            message.textContent =
                "登録されているユーザーがいません。";

            memberList.appendChild(message);

            return;

        }


        /* =================================
           ユーザーごとの選択欄を生成
        ================================= */

        users.forEach(user => {

            const label =
                document.createElement("label");

            label.className = "member-option";


            const checkbox =
                document.createElement("input");

            checkbox.type = "checkbox";

            checkbox.value =
                String(user.user_id);


            const span =
                document.createElement("span");

            span.textContent =
                user.display_name;


            label.appendChild(checkbox);

            label.appendChild(span);

            memberList.appendChild(label);

        });


        /* =================================
           検索結果なしメッセージ
        ================================= */

        const emptyMessage =
            document.createElement("div");

        emptyMessage.id =
            "memberSearchEmpty";

        emptyMessage.className =
            "p-3 text-secondary small d-none";

        emptyMessage.textContent =
            "該当するメンバーが見つかりません。";

        memberList.appendChild(emptyMessage);

    }


    /* =====================================
       メンバー検索
    ===================================== */

    function filterMembers() {

        const keyword = memberSearch.value
            .trim()
            .toLocaleLowerCase("ja");

        let visibleCount = 0;

        memberList.querySelectorAll(
            ".member-option"
        ).forEach(option => {

            const name = option.textContent
                .toLocaleLowerCase("ja");

            const matched =
                name.includes(keyword);

            option.classList.toggle(
                "is-hidden",
                !matched
            );

            if (matched) {

                visibleCount++;

            }

        });

        const emptyMessage =
            document.getElementById(
                "memberSearchEmpty"
            );

        if (emptyMessage) {

            emptyMessage.classList.toggle(
                "d-none",
                visibleCount !== 0
            );

        }

    }


    /* =====================================
       DBから部門・ユーザー情報を取得
    ===================================== */

    async function loadFormData() {

        isLoading = true;

        canCreate = false;

        clearError();

        loadingArea.classList.remove("d-none");

        updateControls();


        try {

            const response = await fetch(
                DATA_API_URL,
                {
                    method: "GET",

                    credentials: "same-origin",

                    cache: "no-store",

                    headers: {

                        "Accept": "application/json"

                    }
                }
            );


            const result =
                await readResponse(response);


            /* =================================
               取得データを保存
            ================================= */

            users = Array.isArray(result.users)
                ? result.users
                : [];

            departments =
                Array.isArray(result.departments)
                    ? result.departments
                    : [];

            canCreate =
                result.can_create === true;


            /* =================================
               選択肢を画面へ反映
            ================================= */

            renderParentDepartments();

            renderManagers();

            renderMembers();

            updateSelectedMemberCount();

            filterMembers();


            if (!canCreate) {

                showError(
                    "部門を追加する権限がありません。"
                );

            }


        } catch (error) {

            console.error(
                "部門情報取得エラー:",
                error
            );

            canCreate = false;

            showError(error.message);

            memberList.textContent =
                "ユーザー情報の取得に失敗しました。";


        } finally {

            isLoading = false;

            loadingArea.classList.add("d-none");

            updateControls();

        }

    }


    /* =====================================
       文字数カウントイベント
    ===================================== */

    nameInput.addEventListener(
        "input",
        updateCharacterCount
    );

    descriptionInput.addEventListener(
        "input",
        updateCharacterCount
    );


    /* =====================================
       メンバー検索イベント
    ===================================== */

    memberSearch.addEventListener(
        "input",
        filterMembers
    );


    /* =====================================
       メンバー選択イベント
    ===================================== */

    memberList.addEventListener(
        "change",
        event => {

            if (
                event.target.matches(
                    "input[type='checkbox']"
                )
            ) {

                updateSelectedMemberCount();

            }

        }
    );


    /* =====================================
       管理者選択イベント
    ===================================== */

    managerSelect.addEventListener(
        "change",
        updateSelectedMemberCount
    );


    /* =====================================
       フォーム初期化
    ===================================== */

    function resetDepartmentForm() {

        form.reset();

        memberSearch.value = "";

        clearError();

        updateCharacterCount();

        updateSelectedMemberCount();

        filterMembers();

    }


    /* =====================================
       部門追加処理
    ===================================== */

    form.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            /* =================================
               二重送信・権限確認
            ================================= */

            if (
                isLoading ||
                isSubmitting ||
                !canCreate
            ) {

                return;

            }

            clearError();


            /* =================================
               入力チェック
            ================================= */

            if (!form.reportValidity()) {

                return;

            }

            const departmentName =
                nameInput.value.trim();

            if (!departmentName) {

                nameInput.setCustomValidity(
                    "部門名を入力してください。"
                );

                nameInput.reportValidity();

                nameInput.setCustomValidity("");

                return;

            }


            /* =================================
               入力値取得
            ================================= */

            const parentDepartment =
                parentSelect.value === "root"

                    ? null

                    : Number(parentSelect.value);


            const description =
                descriptionInput.value.trim();


            const manager =
                managerSelect.value === ""

                    ? null

                    : Number(managerSelect.value);


            const members =
                getAllMemberIds();


            /* =================================
               PHPへ送信するJSONデータ
            ================================= */

            const departmentData = {

                name: departmentName,

                parentDepartment: parentDepartment,

                description: description,

                manager: manager,

                members: members

            };


            /* =================================
               確認用の上位部門名
            ================================= */

            const parentName =
                parentSelect.selectedOptions[0]
                    ?.textContent.trim() || "なし";


            /* =================================
               確認用の管理者名
            ================================= */

            const managerName =
                manager === null

                    ? "未設定"

                    : managerSelect.selectedOptions[0]
                        ?.textContent.trim() || "未設定";


            /* =================================
               確認用のメンバー名
            ================================= */

            const memberNames = users
                .filter(user =>

                    members.includes(
                        Number(user.user_id)
                    )

                )
                .map(user => user.display_name);


            /* =================================
               登録確認
            ================================= */

            const message =

                "以下の内容で部門を作成しますか？\n\n" +

                `部門名：${departmentName}\n` +

                `上位部門：${parentName}\n` +

                `部門の説明：${description || "未設定"}\n` +

                `管理者：${managerName}\n` +

                `メンバー数：${members.length}名\n` +

                `メンバー：${memberNames.join("、") || "なし"}`;


            if (!window.confirm(message)) {

                return;

            }


            /* =================================
               送信中に変更
            ================================= */

            isSubmitting = true;

            updateControls();


            try {


                /* =============================
                   PHPへPOST送信
                ============================= */

                const response = await fetch(
                    API_URL,
                    {

                        method: "POST",

                        credentials: "same-origin",

                        headers: {

                            "Content-Type":
                                "application/json",

                            "Accept":
                                "application/json"

                        },

                        body: JSON.stringify(
                            departmentData
                        )

                    }
                );


                const result =
                    await readResponse(response);


                /* =============================
                   登録成功
                ============================= */

                alert(

                    "部門を正常に登録しました。\n\n" +

                    `部門ID：${result.dept_id}\n` +

                    `部門名：${result.dept_name}\n` +

                    `メンバー数：${result.member_count}名`

                );


                /* =============================
                   フォーム初期化
                ============================= */

                resetDepartmentForm();


                /* =============================
                   部門一覧を再取得

                   新しく作成した部門を
                   上位部門として選択可能にする
                ============================= */

                await loadFormData();


            } catch (error) {

                console.error(
                    "部門追加エラー:",
                    error
                );

                showError(error.message);

                alert(error.message);


            } finally {

                isSubmitting = false;

                updateControls();

            }

        }
    );


    /* =====================================
       初期表示
    ===================================== */

    updateCharacterCount();

    updateSelectedMemberCount();

    loadFormData();

});