
/* ========================================
   Tasfina 部門追加専用JavaScript
======================================== */

document.addEventListener("DOMContentLoaded", () => {

    /* =====================================
       HTML要素の取得
    ===================================== */

    const form = document.getElementById("departmentForm");

    if (!form) {
        return;
    }

    const getElement = id => document.getElementById(id);

    const nameInput = getElement("departmentName");
    const parentSelect = getElement("parentDepartment");
    const descriptionInput = getElement("departmentDescription");
    const managerSelect = getElement("departmentManager");

    const memberSearch = getElement("memberSearch");
    const memberList = getElement("memberList");

    const nameCount = getElement("nameCount");
    const descriptionCount = getElement("descriptionCount");
    const selectedMemberCount = getElement("selectedMemberCount");

    const errorArea = getElement("departmentError");
    const loadingArea = getElement("departmentLoading");

    const submitButton = getElement("departmentSubmitButton");
    const submitSpinner = getElement("departmentSubmitSpinner");
    const submitIcon = getElement("departmentSubmitIcon");
    const submitText = getElement("departmentSubmitText");


    /* =====================================
       部門アイコン関連のHTML要素
    ===================================== */

    const iconSettings = getElement("departmentIconSettings");

    const iconPreview = getElement("departmentIconPreview");
    const iconPreviewSymbol = getElement("departmentIconPreviewSymbol");
    const iconPreviewImage = getElement("departmentIconPreviewImage");

    const iconModeInputs = form.querySelectorAll(
        'input[name="departmentIconMode"]'
    );

    const iconModeDefault = getElement("departmentIconModeDefault");

    const iconDefaultPanel = getElement("departmentIconDefaultPanel");
    const iconPresetPanel = getElement("departmentIconPresetPanel");
    const iconImagePanel = getElement("departmentIconImagePanel");

    const iconGrid = getElement("departmentIconGrid");
    const iconSelectedName = getElement("departmentIconSelectedName");

    const iconColorList = getElement("departmentIconColorList");
    const iconCustomColor = getElement("departmentIconCustomColor");
    const iconColorValue = getElement("departmentIconColorValue");

    const iconDropArea = getElement("departmentIconDropArea");
    const iconFileInput = getElement("departmentIconFile");

    const iconFileInfo = getElement("departmentIconFileInfo");
    const iconFileName = getElement("departmentIconFileName");
    const iconFileSize = getElement("departmentIconFileSize");

    const iconRemoveImageButton =
        getElement("departmentIconRemoveImageButton");

    const iconErrorArea = getElement("departmentIconError");

    const iconTypeInput = getElement("departmentIconType");
    const iconNameInput = getElement("departmentIconName");
    const iconColorInput = getElement("departmentIconColor");


    /* =====================================
       バックエンドAPI
    ===================================== */

    const API_URL =
        "../../backend/bumon_tuika.php";

    const DATA_API_URL =
        "../../backend/department_api.php?action=form_data";


    /* =====================================
       アイコンの基本設定
    ===================================== */

    const DEFAULT_ICON = "diagram-3-fill";

    const DEFAULT_COLOR = "#5085c5";

    const MAX_FILE_SIZE = 5 * 1024 * 1024;

    const MAX_IMAGE_DIMENSION = 4096;

    const ALLOWED_IMAGE_TYPES = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];


    /* =====================================
       プリセットアイコン一覧
    ===================================== */

    const PRESET_ICONS = [

        { name: "people-fill", label: "グループ" },
        { name: "person-fill", label: "人物" },
        { name: "person-workspace", label: "作業者" },
        { name: "code-slash", label: "プログラミング" },

        { name: "code-square", label: "コード" },
        { name: "laptop", label: "ノートPC" },
        { name: "pc-display", label: "デスクトップPC" },
        { name: "display", label: "ディスプレイ" },

        { name: "briefcase-fill", label: "業務" },
        { name: "building", label: "会社" },
        { name: "calendar-event-fill", label: "予定" },
        { name: "calendar-check-fill", label: "スケジュール" },

        { name: "chat-dots-fill", label: "チャット" },
        { name: "chat-left-text-fill", label: "メッセージ" },
        { name: "star-fill", label: "スター" },
        { name: "heart-fill", label: "ハート" },

        { name: "cup-hot-fill", label: "カフェ" },
        { name: "gear-fill", label: "設定" },
        { name: "flag-fill", label: "フラッグ" },
        { name: "book-fill", label: "書籍" },

        { name: "mortarboard-fill", label: "教育" },
        { name: "lightbulb-fill", label: "アイデア" },
        { name: "clipboard-check-fill", label: "チェックリスト" },
        { name: "check-circle-fill", label: "完了" },

        { name: "diagram-3-fill", label: "組織図" },
        { name: "globe", label: "グローバル" },
        { name: "rocket-takeoff-fill", label: "ロケット" },
        { name: "palette-fill", label: "デザイン" },

        { name: "music-note-beamed", label: "音楽" },
        { name: "camera-fill", label: "カメラ" },
        { name: "image-fill", label: "画像" },
        { name: "bell-fill", label: "通知" },

        { name: "folder-fill", label: "フォルダー" },
        { name: "shield-fill", label: "セキュリティ" },
        { name: "tools", label: "工具" },
        { name: "trophy-fill", label: "トロフィー" },

        { name: "house-fill", label: "ホーム" },
        { name: "clock-fill", label: "時計" },
        { name: "graph-up", label: "グラフ" },
        { name: "kanban-fill", label: "タスク管理" }

    ];


    /* =====================================
       背景色一覧
    ===================================== */

    const PRESET_COLORS = [

        { color: "#5085c5", label: "標準ブルー" },
        { color: "#225479", label: "ネイビー" },
        { color: "#0866d8", label: "ブルー" },
        { color: "#198754", label: "グリーン" },
        { color: "#dc3545", label: "レッド" },
        { color: "#fd7e14", label: "オレンジ" },
        { color: "#7952b3", label: "パープル" },
        { color: "#d63384", label: "ピンク" },
        { color: "#0891b2", label: "シアン" },
        { color: "#64748b", label: "グレー" }

    ];


    /* =====================================
       状態管理
    ===================================== */

    let users = [];

    let departments = [];

    let isLoading = false;

    let isSubmitting = false;

    let canCreate = false;

    let csrfToken = "";


    /* =====================================
       アイコン状態管理
    ===================================== */

    let iconType = "default";

    let selectedIcon = DEFAULT_ICON;

    let selectedColor = DEFAULT_COLOR;

    let selectedImageFile = null;

    let imagePreviewUrl = null;

    let isValidatingImage = false;

    let imageValidationId = 0;


    /* =====================================
       エラーメッセージ
    ===================================== */

    function showError(message) {

        errorArea.textContent = message;

        errorArea.classList.remove("d-none");

    }

    function clearError() {

        errorArea.textContent = "";

        errorArea.classList.add("d-none");

    }

    function showIconError(message) {

        iconErrorArea.textContent = message;

        iconErrorArea.hidden = false;

    }

    function clearIconError() {

        iconErrorArea.textContent = "";

        iconErrorArea.hidden = true;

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

        iconSettings.disabled = disabled;

        iconFileInput.disabled =
            disabled ||
            iconType !== "image";

        submitButton.disabled =
            disabled ||
            isValidatingImage;

        memberList.querySelectorAll(
            "input[type='checkbox']"
        ).forEach(checkbox => {

            checkbox.disabled = disabled;

        });

        submitSpinner.hidden = !isSubmitting;

        submitIcon.hidden = isSubmitting;

        submitText.textContent = isSubmitting
            ? "登録中..."
            : "部門を追加";

    }


    /* =====================================
       アイコン操作可能判定
    ===================================== */

    function canEditIcon() {

        return (
            canCreate &&
            !isLoading &&
            !isSubmitting
        );

    }


    /* =====================================
       選択メンバー取得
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

        if (response.status === 401) {

            window.location.href = "login.html";

            throw new Error(
                "ログイン情報が無効です。"
            );

        }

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

        if (
            !response.ok ||
            !result ||
            result.success !== true
        ) {

            throw new Error(

                result?.message ||

                result?.comment ||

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


        /* 検索結果なしメッセージ */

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
            .normalize("NFKC")
            .toLocaleLowerCase("ja");

        let visibleCount = 0;

        memberList.querySelectorAll(
            ".member-option"
        ).forEach(option => {

            const name = option.textContent
                .normalize("NFKC")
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
            getElement("memberSearchEmpty");

        if (emptyMessage) {

            emptyMessage.classList.toggle(
                "d-none",
                visibleCount !== 0
            );

        }

    }


    /* =====================================
       アイコン一覧生成
    ===================================== */

    function renderIconGrid() {

        iconGrid.replaceChildren();

        PRESET_ICONS.forEach(item => {

            const button =
                document.createElement("button");

            button.type = "button";

            button.className =
                "department-icon-option";

            button.dataset.icon = item.name;

            button.title = item.label;

            button.setAttribute(
                "aria-label",
                item.label
            );

            const icon =
                document.createElement("i");

            icon.className =
                `bi bi-${item.name}`;

            icon.setAttribute(
                "aria-hidden",
                "true"
            );

            button.appendChild(icon);

            button.addEventListener(
                "click",
                () => {

                    if (!canEditIcon()) {

                        return;

                    }

                    selectedIcon = item.name;

                    clearIconError();

                    updateIconSelection();

                    updateIconPreview();

                    updateIconHiddenValues();

                }
            );

            iconGrid.appendChild(button);

        });

        updateIconSelection();

    }


    /* =====================================
       アイコン選択状態更新
    ===================================== */

    function updateIconSelection() {

        iconGrid.querySelectorAll(
            "button[data-icon]"
        ).forEach(button => {

            const selected =
                button.dataset.icon === selectedIcon;

            button.classList.toggle(
                "is-selected",
                selected
            );

            button.setAttribute(
                "aria-pressed",
                String(selected)
            );

        });

        const currentIcon = PRESET_ICONS.find(
            item => item.name === selectedIcon
        );

        iconSelectedName.textContent =

            `選択中：${currentIcon?.label || "組織図"}`;

    }


    /* =====================================
       背景色一覧生成
    ===================================== */

    function renderIconColors() {

        iconColorList.replaceChildren();

        PRESET_COLORS.forEach(item => {

            const button =
                document.createElement("button");

            button.type = "button";

            button.className =
                "department-icon-color-option";

            button.dataset.color = item.color;

            button.title = item.label;

            button.setAttribute(
                "aria-label",
                item.label
            );

            button.style.setProperty(
                "--swatch-color",
                item.color
            );

            const checkIcon =
                document.createElement("i");

            checkIcon.className =
                "bi bi-check-lg";

            checkIcon.setAttribute(
                "aria-hidden",
                "true"
            );

            checkIcon.hidden = true;

            button.appendChild(checkIcon);

            button.addEventListener(
                "click",
                () => {

                    if (!canEditIcon()) {

                        return;

                    }

                    setIconColor(item.color);

                }
            );

            iconColorList.appendChild(button);

        });

        updateColorSelection();

    }


    /* =====================================
       背景色変更
    ===================================== */

    function setIconColor(color) {

        if (
            typeof color !== "string" ||
            !/^#[0-9a-fA-F]{6}$/.test(color)
        ) {

            return;

        }

        selectedColor =
            color.toLowerCase();

        updateColorSelection();

        updateIconPreview();

        updateIconHiddenValues();

    }


    /* =====================================
       背景色選択状態更新
    ===================================== */

    function updateColorSelection() {

        iconColorList.querySelectorAll(
            "button[data-color]"
        ).forEach(button => {

            const selected =
                button.dataset.color.toLowerCase()
                === selectedColor.toLowerCase();

            button.classList.toggle(
                "is-selected",
                selected
            );

            button.setAttribute(
                "aria-pressed",
                String(selected)
            );

            const checkIcon =
                button.querySelector("i");

            if (checkIcon) {

                checkIcon.hidden = !selected;

            }

        });

        iconCustomColor.value =
            selectedColor;

        iconColorValue.textContent =
            selectedColor.toUpperCase();

    }


    /* =====================================
       アイコンプレビュー更新
    ===================================== */

    function updateIconPreview() {

        /* 初期状態 */

        iconPreviewImage.hidden = true;

        iconPreviewSymbol.hidden = false;


        /* デフォルトアイコン */

        if (iconType === "default") {

            iconPreviewSymbol.className =
                `bi bi-${DEFAULT_ICON}`;

            iconPreview.style.setProperty(
                "--department-icon-color",
                DEFAULT_COLOR
            );

            return;

        }


        /* プリセットアイコン */

        if (iconType === "preset") {

            iconPreviewSymbol.className =
                `bi bi-${selectedIcon}`;

            iconPreview.style.setProperty(
                "--department-icon-color",
                selectedColor
            );

            return;

        }


        /* アップロード画像 */

        if (
            iconType === "image" &&
            selectedImageFile &&
            imagePreviewUrl
        ) {

            iconPreviewSymbol.hidden = true;

            iconPreviewImage.src =
                imagePreviewUrl;

            iconPreviewImage.hidden = false;

            iconPreview.style.setProperty(
                "--department-icon-color",
                DEFAULT_COLOR
            );

            return;

        }


        /* 画像未選択 */

        iconPreviewSymbol.className =
            "bi bi-image";

        iconPreview.style.setProperty(
            "--department-icon-color",
            DEFAULT_COLOR
        );

    }


    /* =====================================
       hidden入力欄更新
    ===================================== */

    function updateIconHiddenValues() {

        iconTypeInput.value =
            iconType;

        iconNameInput.value =
            iconType === "preset"
                ? selectedIcon
                : DEFAULT_ICON;

        iconColorInput.value =
            iconType === "preset"
                ? selectedColor
                : DEFAULT_COLOR;

    }


    /* =====================================
       アイコン種類切り替え
    ===================================== */

    function setIconType(type) {

        const allowedTypes = [
            "default",
            "preset",
            "image"
        ];

        if (!allowedTypes.includes(type)) {

            return;

        }

        /* 処理中の画像検証を無効化 */

        if (
            iconType === "image" &&
            type !== "image"
        ) {

            imageValidationId++;

            isValidatingImage = false;

        }

        iconType = type;

        clearIconError();

        iconDefaultPanel.hidden =
            type !== "default";

        iconPresetPanel.hidden =
            type !== "preset";

        iconImagePanel.hidden =
            type !== "image";

        iconModeInputs.forEach(input => {

            input.checked =
                input.value === type;

            const label = input.closest(
                ".department-icon-mode-option"
            );

            if (label) {

                label.classList.toggle(
                    "is-selected",
                    input.checked
                );

            }

        });

        updateIconPreview();

        updateIconHiddenValues();

        updateControls();

    }


    /* =====================================
       ファイルサイズ表示
    ===================================== */

    function formatFileSize(bytes) {

        if (bytes < 1024) {

            return `${bytes} B`;

        }

        if (bytes < 1024 * 1024) {

            return `${(bytes / 1024).toFixed(1)} KB`;

        }

        return `${(
            bytes / (1024 * 1024)
        ).toFixed(2)} MB`;

    }


    /* =====================================
       画像プレビューURLの解放
    ===================================== */

    function releaseImagePreviewUrl() {

        iconPreviewImage.removeAttribute("src");

        if (imagePreviewUrl) {

            URL.revokeObjectURL(
                imagePreviewUrl
            );

            imagePreviewUrl = null;

        }

    }


    /* =====================================
       画像サイズ確認
    ===================================== */

    function getImageDimensions(url) {

        return new Promise((resolve, reject) => {

            const image = new Image();

            image.onload = () => {

                resolve({

                    width: image.naturalWidth,

                    height: image.naturalHeight

                });

            };

            image.onerror = () => {

                reject(
                    new Error(
                        "画像を読み込めませんでした。"
                    )
                );

            };

            image.src = url;

        });

    }


    /* =====================================
       選択画像情報更新
    ===================================== */

    function updateImageFileInfo() {

        if (!selectedImageFile) {

            iconFileInfo.hidden = true;

            iconFileName.textContent = "";

            iconFileSize.textContent = "";

            return;

        }

        iconFileName.textContent =
            selectedImageFile.name;

        iconFileSize.textContent =
            formatFileSize(
                selectedImageFile.size
            );

        iconFileInfo.hidden = false;

    }


    /* =====================================
       画像選択処理
    ===================================== */

    async function selectIconImage(file) {

        if (
            !canEditIcon() ||
            iconType !== "image"
        ) {

            return;

        }

        if (!file) {

            return;

        }

        const validationId =
            ++imageValidationId;

        isValidatingImage = true;

        clearIconError();

        updateControls();

        let temporaryUrl = null;

        try {

            /* 画像形式チェック */

            if (
                !ALLOWED_IMAGE_TYPES.includes(
                    file.type
                )
            ) {

                throw new Error(
                    "JPG・PNG・WebP形式の画像を選択してください。"
                );

            }


            /* ファイル容量チェック */

            if (
                file.size === 0 ||
                file.size > MAX_FILE_SIZE
            ) {

                throw new Error(
                    "画像ファイルは5MB以内にしてください。"
                );

            }


            /* 一時プレビューURL生成 */

            temporaryUrl =
                URL.createObjectURL(file);


            /* 画像の縦横サイズ確認 */

            const dimensions =
                await getImageDimensions(
                    temporaryUrl
                );


            /* 別の画像が選択された場合 */

            if (
                validationId !== imageValidationId ||
                iconType !== "image"
            ) {

                return;

            }

            if (
                dimensions.width <= 0 ||
                dimensions.height <= 0 ||
                dimensions.width > MAX_IMAGE_DIMENSION ||
                dimensions.height > MAX_IMAGE_DIMENSION
            ) {

                throw new Error(
                    "画像の縦横は4096px以内にしてください。"
                );

            }


            /* 以前の画像を解放 */

            releaseImagePreviewUrl();


            /* 新しい画像を保存 */

            selectedImageFile = file;

            imagePreviewUrl = temporaryUrl;

            temporaryUrl = null;

            updateImageFileInfo();

            updateIconPreview();

            updateIconHiddenValues();

        } catch (error) {

            if (
                validationId === imageValidationId
            ) {

                showIconError(error.message);

                iconFileInput.value = "";

            }

        } finally {

            if (temporaryUrl) {

                URL.revokeObjectURL(
                    temporaryUrl
                );

            }

            if (
                validationId === imageValidationId
            ) {

                isValidatingImage = false;

                updateControls();

            }

        }

    }


    /* =====================================
       選択画像の解除
    ===================================== */

    function removeIconImage() {

        imageValidationId++;

        isValidatingImage = false;

        selectedImageFile = null;

        iconFileInput.value = "";

        releaseImagePreviewUrl();

        clearIconError();

        updateImageFileInfo();

        updateIconPreview();

        updateIconHiddenValues();

        updateControls();

    }


    /* =====================================
       アイコン設定初期化
    ===================================== */

    function resetIconSettings() {

        removeIconImage();

        selectedIcon = DEFAULT_ICON;

        selectedColor = DEFAULT_COLOR;

        iconModeDefault.checked = true;

        updateIconSelection();

        updateColorSelection();

        setIconType("default");

        clearIconError();

    }


    /* =====================================
       アイコン設定の入力チェック
    ===================================== */

    function validateIconSettings() {

        if (isValidatingImage) {

            showIconError(
                "画像を確認しています。しばらくお待ちください。"
            );

            return false;

        }

        if (
            iconType === "preset" &&
            !PRESET_ICONS.some(
                item => item.name === selectedIcon
            )
        ) {

            showIconError(
                "有効なアイコンを選択してください。"
            );

            return false;

        }

        if (
            iconType === "preset" &&
            !/^#[0-9a-fA-F]{6}$/.test(
                selectedColor
            )
        ) {

            showIconError(
                "背景色が正しくありません。"
            );

            return false;

        }

        if (
            iconType === "image" &&
            !selectedImageFile
        ) {

            showIconError(
                "アイコン画像を選択してください。"
            );

            iconSettings.scrollIntoView({

                behavior: "smooth",

                block: "center"

            });

            return false;

        }

        return true;

    }


    /* =====================================
       確認用アイコン名取得
    ===================================== */

    function getIconSummary() {

        if (iconType === "default") {

            return "デフォルト";

        }

        if (iconType === "preset") {

            const icon = PRESET_ICONS.find(
                item => item.name === selectedIcon
            );

            return (

                `${icon?.label || selectedIcon}` +

                `（背景色：${selectedColor}）`

            );

        }

        if (
            iconType === "image" &&
            selectedImageFile
        ) {

            return selectedImageFile.name;

        }

        return "未設定";

    }


    /* =====================================
       DBから部門・ユーザー情報を取得
    ===================================== */

    async function loadFormData() {

        isLoading = true;

        canCreate = false;

        clearError();

        loadingArea.classList.remove(
            "d-none"
        );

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


            /* 取得データを保存 */

            users = Array.isArray(result.users)
                ? result.users
                : [];

            departments =
                Array.isArray(result.departments)
                    ? result.departments
                    : [];

            canCreate =
                result.can_create === true;

            csrfToken =
                typeof result.csrf_token === "string"
                    ? result.csrf_token
                    : "";


            /* 選択肢を画面へ反映 */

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

            loadingArea.classList.add(
                "d-none"
            );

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
       アイコン種類変更イベント
    ===================================== */

    iconModeInputs.forEach(input => {

        input.addEventListener(

            "change",

            () => {

                if (
                    canEditIcon() &&
                    input.checked
                ) {

                    setIconType(input.value);

                }

            }

        );

    });


    /* =====================================
       カスタムカラー変更イベント
    ===================================== */

    iconCustomColor.addEventListener(

        "input",

        () => {

            if (!canEditIcon()) {

                return;

            }

            setIconColor(
                iconCustomColor.value
            );

        }

    );


    /* =====================================
       画像選択イベント
    ===================================== */

    iconFileInput.addEventListener(

        "change",

        async () => {

            const file =
                iconFileInput.files?.[0];

            if (file) {

                await selectIconImage(file);

            }

        }

    );


    /* =====================================
       画像解除イベント
    ===================================== */

    iconRemoveImageButton.addEventListener(

        "click",

        () => {

            if (!canEditIcon()) {

                return;

            }

            removeIconImage();

        }

    );


    /* =====================================
       ドラッグ＆ドロップ
    ===================================== */

    iconDropArea.addEventListener(

        "dragenter",

        event => {

            event.preventDefault();

            if (
                canEditIcon() &&
                iconType === "image"
            ) {

                iconDropArea.classList.add(
                    "is-dragover"
                );

            }

        }

    );

    iconDropArea.addEventListener(

        "dragover",

        event => {

            event.preventDefault();

            if (event.dataTransfer) {

                event.dataTransfer.dropEffect =

                    canEditIcon() &&
                    iconType === "image"

                        ? "copy"

                        : "none";

            }

        }

    );

    iconDropArea.addEventListener(

        "dragleave",

        event => {

            if (
                event.relatedTarget instanceof Node &&
                iconDropArea.contains(
                    event.relatedTarget
                )
            ) {

                return;

            }

            iconDropArea.classList.remove(
                "is-dragover"
            );

        }

    );

    iconDropArea.addEventListener(

        "drop",

        async event => {

            event.preventDefault();

            iconDropArea.classList.remove(
                "is-dragover"
            );

            if (
                !canEditIcon() ||
                iconType !== "image"
            ) {

                return;

            }

            const files =
                event.dataTransfer?.files;

            if (!files || files.length === 0) {

                return;

            }

            if (files.length > 1) {

                showIconError(
                    "画像は1枚だけ選択してください。"
                );

                return;

            }

            iconFileInput.value = "";

            await selectIconImage(
                files[0]
            );

        }

    );


    /* =====================================
       フォーム初期化
    ===================================== */

    function resetDepartmentForm() {

        form.reset();

        memberSearch.value = "";

        clearError();

        resetIconSettings();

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


            /* 二重送信・権限確認 */

            if (

                isLoading ||

                isSubmitting ||

                isValidatingImage ||

                !canCreate

            ) {

                return;

            }

            clearError();

            clearIconError();


            /* 入力チェック */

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

            if (
                Array.from(departmentName).length > 50
            ) {

                showError(
                    "部門名は50文字以内にしてください。"
                );

                return;

            }

            if (!validateIconSettings()) {

                return;

            }


            /* 入力値取得 */

            const parentDepartment =

                parentSelect.value === "root"

                    ? null

                    : Number(parentSelect.value);

            const description =
                descriptionInput.value.trim();

            if (
                Array.from(description).length > 300
            ) {

                showError(
                    "部門の説明は300文字以内にしてください。"
                );

                return;

            }

            const manager =

                managerSelect.value === ""

                    ? null

                    : Number(managerSelect.value);

            const members =
                getAllMemberIds();


            /* 確認用の上位部門名 */

            const parentName =

                parentSelect.selectedOptions[0]
                    ?.textContent.trim() || "なし";


            /* 確認用の管理者名 */

            const managerName =

                manager === null

                    ? "未設定"

                    : managerSelect.selectedOptions[0]
                        ?.textContent.trim() || "未設定";


            /* 確認用のメンバー名 */

            const memberNames = users

                .filter(user =>

                    members.includes(
                        Number(user.user_id)
                    )

                )

                .map(user => user.display_name);


            /* 登録確認 */

            const message =

                "以下の内容で部門を作成しますか？\n\n" +

                `部門名：${departmentName}\n` +

                `上位部門：${parentName}\n` +

                `部門の説明：${description || "未設定"}\n` +

                `部門アイコン：${getIconSummary()}\n` +

                `管理者：${managerName}\n` +

                `メンバー数：${members.length}名\n` +

                `メンバー：${memberNames.join("、") || "なし"}`;

            if (!window.confirm(message)) {

                return;

            }


            /* =================================
               PHPへ送信するデータ
            ================================= */

            const departmentData = {

                name: departmentName,

                parentDepartment: parentDepartment,

                description: description,

                manager: manager,

                members: members,

                icon_type: iconType,

                icon_name:
                    iconType === "preset"
                        ? selectedIcon
                        : DEFAULT_ICON,

                icon_color:
                    iconType === "preset"
                        ? selectedColor
                        : DEFAULT_COLOR

            };


            /* =================================
               送信形式の準備
            ================================= */

            const headers = {

                "Accept": "application/json"

            };

            if (csrfToken) {

                headers["X-CSRF-Token"] =
                    csrfToken;

            }

            let requestBody;


            /* =================================
               画像アイコンの場合

               FormDataで送信
            ================================= */

            if (
                iconType === "image" &&
                selectedImageFile
            ) {

                const formData =
                    new FormData();

                formData.append(
                    "name",
                    departmentData.name
                );

                formData.append(
                    "parentDepartment",
                    parentDepartment === null
                        ? ""
                        : String(parentDepartment)
                );

                formData.append(
                    "description",
                    departmentData.description
                );

                formData.append(
                    "manager",
                    manager === null
                        ? ""
                        : String(manager)
                );

                formData.append(
                    "members",
                    JSON.stringify(members)
                );

                formData.append(
                    "icon_type",
                    departmentData.icon_type
                );

                formData.append(
                    "icon_name",
                    departmentData.icon_name
                );

                formData.append(
                    "icon_color",
                    departmentData.icon_color
                );

                formData.append(

                    "icon_file",

                    selectedImageFile,

                    selectedImageFile.name

                );

                requestBody = formData;

                /*
                   FormData送信時は
                   Content-Typeを手動指定しない
                */

            } else {


                /* =============================
                   デフォルト・プリセットの場合

                   従来と同じJSON形式で送信
                ============================= */

                headers["Content-Type"] =
                    "application/json";

                requestBody =
                    JSON.stringify(
                        departmentData
                    );

            }


            /* =================================
               登録中に変更
            ================================= */

            isSubmitting = true;

            updateControls();

            try {


                /* PHPへPOST送信 */

                const response = await fetch(

                    API_URL,

                    {

                        method: "POST",

                        credentials: "same-origin",

                        headers: headers,

                        body: requestBody

                    }

                );

                const result =
                    await readResponse(response);


                /* 登録成功 */

                alert(

                    "部門を正常に登録しました。\n\n" +

                    `部門ID：${result.dept_id}\n` +

                    `部門名：${result.dept_name}\n` +

                    `メンバー数：${result.member_count}名`

                );


                /* フォーム初期化 */

                resetDepartmentForm();


                /* 部門一覧を再取得 */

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
       ページ終了時の画像URL解放
    ===================================== */

    window.addEventListener(

        "pagehide",

        event => {

            if (!event.persisted) {

                imageValidationId++;

                releaseImagePreviewUrl();

            }

        }

    );


    /* =====================================
       初期表示
    ===================================== */

    renderIconGrid();

    renderIconColors();

    resetIconSettings();

    updateCharacterCount();

    updateSelectedMemberCount();

    updateControls();

    loadFormData();

});
