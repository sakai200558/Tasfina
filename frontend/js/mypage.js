
/* ========================================
   Tasfina マイページ専用JavaScript
======================================== */

document.addEventListener("DOMContentLoaded", async () => {

    /* ========================================
       ログイン中のユーザー情報取得
    ======================================== */

    await loadMyPageUser();
    await loadMyPageTasks();
    await loadMyPageBurdenScore();
    await loadMyPageLatestNotice();

    /* ========================================
       所属部門コードのコピー
    ======================================== */

    const copyButton =
        document.getElementById("copyDeptCode");

    const copyMessage =
        document.getElementById("copyMessage");

    let messageTimer;


    /* ========================================
       コピー結果メッセージ
    ======================================== */

    function showCopyMessage(message) {

        if (!copyMessage) {
            return;
        }

        copyMessage.textContent = message;

        copyMessage.classList.add("show");

        clearTimeout(messageTimer);

        messageTimer = setTimeout(() => {

            copyMessage.classList.remove("show");

        }, 2500);

    }


    /* ========================================
       所属部門コードのコピー処理
    ======================================== */

    if (copyButton) {

        copyButton.addEventListener("click", async () => {

            const deptCode =
                copyButton.dataset.code || "";

            if (!deptCode) {

                showCopyMessage(
                    "コピーできる所属部門コードがありません"
                );

                return;
            }

            try {

                await navigator.clipboard.writeText(
                    deptCode
                );

                showCopyMessage(
                    "所属部門コードをコピーしました"
                );

            } catch (error) {

                console.error(
                    "コピーに失敗しました:",
                    error
                );

                showCopyMessage(
                    "コピーに失敗しました"
                );

            }

        });

    }

    /*
       プロフィール編集モーダルの処理は
       profile-edit.js に任せます。

       ここではクリックイベントを
       重複登録しません。
    */

});


/* ========================================
   所属部門表示の更新
======================================== */

function updateMyPageDepartment(user) {

    const departmentElement =
        document.getElementById("mypageDepartment");

    const copyButton =
        document.getElementById("copyDeptCode");

    if (!departmentElement) {
        return;
    }

    const departmentName =
        String(user.department_name ?? "").trim();

    const departmentCode =
        String(user.department_code ?? "").trim();


    /* ========================================
       所属部門がある場合
    ======================================== */

    if (departmentName || departmentCode) {

        departmentElement.textContent =
            departmentName
                ? `所属部門：${departmentName}`
                : `所属部門コード：${departmentCode}`;

        if (copyButton) {

            copyButton.dataset.code =
                departmentCode;

            copyButton.hidden =
                !departmentCode;

        }

        return;
    }


    /* ========================================
       所属部門がない場合
    ======================================== */

    departmentElement.textContent =
        "所属部門：未所属";

    if (copyButton) {

        copyButton.dataset.code = "";

        copyButton.hidden = true;

    }

}


/* ========================================
   ログイン中のユーザー情報取得
======================================== */

async function loadMyPageUser() {

    const nameElement =
        document.getElementById("mypageUserName");

    const emailElement =
        document.getElementById("mypageUserEmail");

    const roleElement =
        document.getElementById("mypageUserRole");

    const departmentElement =
        document.getElementById("mypageDepartment");

    const copyButton =
        document.getElementById("copyDeptCode");

    if (!nameElement || !emailElement) {
        return;
    }

    try {

        /* =====================================
           PHPへリクエスト送信
        ===================================== */

        const response = await fetch(
            "../../backend/userprofile.php",
            {
                method: "GET",

                credentials: "same-origin",

                headers: {
                    "Accept": "application/json"
                }
            }
        );


        /* =====================================
           未ログインの場合
        ===================================== */

        if (response.status === 401) {

            window.location.href = "login.html";

            return;
        }


        /* =====================================
           HTTPエラー確認
        ===================================== */

        if (!response.ok) {

            throw new Error(
                `ユーザー情報の取得に失敗しました。HTTP ${response.status}`
            );

        }


        /* =====================================
           JSON取得
        ===================================== */

        const result = await response.json();

        if (
            result.success !== true ||
            !result.user
        ) {

            throw new Error(
                result.message ||
                "ユーザー情報を取得できませんでした。"
            );

        }

        const user = result.user;


        /* =====================================
           ユーザー名表示
        ===================================== */

        nameElement.textContent =
            user.name || "名前未設定";


        /* =====================================
           メールアドレス表示
        ===================================== */

        emailElement.textContent =
            user.email || "メールアドレス未設定";


        /* =====================================
           役職表示
        ===================================== */

        if (roleElement) {

            const roleNames = {
                "1000": "全社管理者",
                "2000": "部門管理者",
                "3000": "一般メンバー",
                "4000": "閲覧専用"
            };

            const roleCode =
                String(user.role_code ?? "");

            const roleName =
                roleNames[roleCode] || "権限未設定";

            const jobTitle =
                user.job_title;

            roleElement.textContent =
                jobTitle
                    ? `${jobTitle}／${roleName}`
                    : roleName;

        }


        /* =====================================
           所属部門表示
        ===================================== */

        updateMyPageDepartment(user);


        console.log(
            "ユーザー情報取得成功:",
            user
        );

    } catch (error) {

        console.error(
            "ユーザー情報取得エラー:",
            error
        );

        nameElement.textContent =
            "取得できませんでした";

        emailElement.textContent = "";

        if (roleElement) {

            roleElement.textContent = "";

        }

        if (departmentElement) {

            departmentElement.textContent =
                "所属部門：取得できませんでした";

        }

        if (copyButton) {

            copyButton.dataset.code = "";

            copyButton.hidden = true;

        }

    }

}

/* ========================================
   マイページ 担当タスク取得
======================================== */

async function loadMyPageTasks() {

    const taskCountElement =
        document.getElementById("mypageTaskCount");

    const pendingCountElement =
        document.getElementById("mypagePendingCount");

    const recentTasksElement =
        document.getElementById("mypageRecentTasks");

    if (
        !taskCountElement ||
        !pendingCountElement ||
        !recentTasksElement
    ) {
        return;
    }

    try {

        /* =====================================
           PHPからタスク取得
        ===================================== */

        const response = await fetch(
            "../../backend/mypage_tasks.php",
            {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                }
            }
        );

        /* =====================================
           未ログイン
        ===================================== */

        if (response.status === 401) {

            window.location.href = "login.html";

            return;
        }

        if (!response.ok) {

            throw new Error(
                `HTTPエラー: ${response.status}`
            );
        }

        const result = await response.json();

        if (
            result.success !== true ||
            !Array.isArray(result.tasks)
        ) {

            throw new Error(
                result.message ||
                "タスクを取得できませんでした。"
            );
        }

        /* =====================================
           進行中の担当タスク（完了・辞退・承認待ち系を除外）
        ===================================== */

        const activeTasks = result.tasks.filter(task => {
            return ![
                "completed",
                "done",
                "closed",
                "完了",
                "declined",
                "辞退済み",
                "pending",
                "hours_pending",
                "hours_change_pending",
                "decline_pending",
                "delete_pending",
                "承認待ち",
                "工数変更承認待ち",
                "辞退申請中",
                "削除申請中"
            ].includes(task.status);
        });

        /* =====================================
           担当タスク件数
        ===================================== */

        const displayAssignedCount = typeof result.assigned_count === "number"
            ? result.assigned_count
            : activeTasks.length;

        taskCountElement.textContent =
            `${displayAssignedCount}件`;

        /* =====================================
           承認待ち件数
        ===================================== */

        pendingCountElement.textContent =
            `${result.pending_count}件`;

        /* =====================================
           最近のタスク表示
        ===================================== */

        renderMyPageTasks(
            activeTasks,
            recentTasksElement
        );

        console.log(
            "マイページタスク取得成功:",
            result
        );

    } catch (error) {

        console.error(
            "マイページタスク取得エラー:",
            error
        );

        taskCountElement.textContent = "取得失敗";

        pendingCountElement.textContent = "取得失敗";

        recentTasksElement.textContent =
            "タスク情報を取得できませんでした。";
    }
}


/* ========================================
   ステータス日本語変換
======================================== */

function translateMyPageTaskStatus(status) {

    const statusNames = {

        "assigned": "未着手",

        "in_progress": "進行中",

        "pending": "承認待ち",

        "hours_pending": "工数変更承認待ち",

        "delete_pending": "削除申請中",

        "decline_pending": "辞退申請中",

        "declined": "辞退済み",

        "completed": "完了",

        "done": "完了",

        "closed": "完了"

    };

    return statusNames[status] || status || "未着手";
}


/* ========================================
   最近のタスク描画
======================================== */

function renderMyPageTasks(tasks, container) {

    container.innerHTML = "";

    /* =====================================
       未完了タスクを表示
    ===================================== */

    const activeTasks = tasks.filter(task => {

        return ![
            "completed",
            "done",
            "closed",
            "完了",
            "declined",
            "辞退済み"
        ].includes(task.status);

    });

    /* =====================================
       タスクがない場合
    ===================================== */

    if (activeTasks.length === 0) {

        const empty = document.createElement("div");

        empty.className = "recent-task-item";

        empty.textContent =
            "現在担当している未完了タスクはありません。";

        container.appendChild(empty);

        return;
    }

    /* =====================================
       最大5件表示
    ===================================== */

    activeTasks.slice(0, 5).forEach(task => {

        const item = document.createElement("div");

        item.className = "recent-task-item";

        /* タスク名 */

        const name = document.createElement("span");

        name.className = "task-name";

        name.textContent =
            task.title || "タスク名未設定";

        /* ステータス */

        const status = document.createElement("span");

        status.className = "task-status";

        status.textContent =
            translateMyPageTaskStatus(task.status);

        /* HTMLへ追加 */

        item.appendChild(name);

        item.appendChild(status);

        container.appendChild(item);

    });
}
/* ========================================
   マイページ 負担スコア取得
   ranking.php 連携版
======================================== */

async function loadMyPageBurdenScore() {

    const scoreElement =
        document.getElementById("mypageBurdenScore");

    if (!scoreElement) {
        return;
    }

    scoreElement.textContent = "読み込み中...";

    try {

        /* =====================================
           ログイン中のユーザー情報を取得
        ===================================== */

        const userResponse = await fetch(
            "../../backend/userprofile.php",
            {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                },
                cache: "no-store"
            }
        );

        if (userResponse.status === 401) {

            window.location.href = "login.html";
            return;
        }

        if (!userResponse.ok) {

            throw new Error(
                "ユーザー情報の取得に失敗しました。"
            );
        }

        const userResult = await userResponse.json();

        if (
            userResult.success !== true ||
            !userResult.user
        ) {

            throw new Error(
                "ログイン中のユーザーを取得できませんでした。"
            );
        }

        const userId = Number(
            userResult.user.user_id ??
            userResult.user.id
        );

        if (!Number.isSafeInteger(userId) || userId <= 0) {

            throw new Error(
                "ユーザーIDを取得できませんでした。"
            );
        }

        /* =====================================
           ランキングAPIから負担スコアを取得
        ===================================== */

        const rankingResponse = await fetch(
            "../../backend/ranking.php",
            {
                method: "GET",
                credentials: "same-origin",
                headers: {
                    "Accept": "application/json"
                },
                cache: "no-store"
            }
        );

        if (rankingResponse.status === 401) {

            window.location.href = "login.html";
            return;
        }

        if (!rankingResponse.ok) {

            throw new Error(
                `ランキング取得エラー: HTTP ${rankingResponse.status}`
            );
        }

        const rankingResult =
            await rankingResponse.json();

        if (
            rankingResult.success !== true ||
            !Array.isArray(rankingResult.users)
        ) {

            throw new Error(
                rankingResult.message ||
                "負担スコアを取得できませんでした。"
            );
        }

        /* =====================================
           自分のランキングデータを検索
        ===================================== */

        const myRanking = rankingResult.users.find(
            user => Number(user.user_id) === userId
        );

        if (!myRanking) {

            scoreElement.textContent = "未取得";

            console.warn(
                "ランキングにログインユーザーが見つかりません。",
                userId
            );

            return;
        }

        /* =====================================
           負担スコアの数値チェック
        ===================================== */

        const rawScore = myRanking.total_score;

        if (
            rawScore === null ||
            rawScore === undefined ||
            rawScore === "" ||
            !Number.isFinite(Number(rawScore))
        ) {

            scoreElement.textContent = "未取得";

            return;
        }

        /* =====================================
           小数点第1位まで表示
        ===================================== */

        const score = Number(rawScore);

        scoreElement.textContent =
            `${score.toFixed(1)}pt`;

        console.log(
            "マイページ負担スコア取得成功:",
            {
                userId: userId,
                score: score
            }
        );

    } catch (error) {

        console.error(
            "マイページ負担スコア取得エラー:",
            error
        );

        scoreElement.textContent = "取得失敗";
    }
}

/* ========================================
   マイページ 最新のお知らせ取得
======================================== */

async function loadMyPageLatestNotice() {
    const targetParagraph = document.getElementById("mypageLatestNoticeText");
    if (!targetParagraph) {
        return;
    }

    try {
        const res = await fetch("../../backend/api_notifications.php", {
            method: "GET",
            credentials: "same-origin",
            headers: { "Accept": "application/json" }
        });

        if (!res.ok) return;

        const list = await res.json();
        if (!Array.isArray(list) || list.length === 0) {
            targetParagraph.textContent = "新しいお知らせはありません。";
            return;
        }

        // 日時が新しい順に並べ替え（未読があれば未読の最新を優先）
        const sorted = [...list].sort((a, b) => new Date(b.date) - new Date(a.date));
        const unread = sorted.filter(n => !n.isRead);
        const latest = unread.length > 0 ? unread[0] : sorted[0];

        const badgePrefix = !latest.isRead ? "【未読】" : "";
        targetParagraph.textContent = `${badgePrefix}${latest.title}（${latest.message}）`;
    } catch (error) {
        console.error("マイページ最新のお知らせ取得エラー:", error);
    }
}
