
/* ========================================
   Tasfina 共通JavaScript
======================================== */

/* ========================================
   HTMLコンポーネント読み込み
======================================== */

async function loadComponent(id, path) {

    const element = document.getElementById(id);

    // 読み込み先が存在しない画面では処理しない
    if (!element) {
        return;
    }

    try {

        const response = await fetch(path);

        if (!response.ok) {
            throw new Error(
                `${path} の読み込みに失敗しました。`
            );
        }

        const html = await response.text();

        element.innerHTML = html;

    } catch (error) {

        console.error("コンポーネント読み込みエラー:", error);

    }
}

/* ========================================
   現在のページを判定して選択状態にする
======================================== */

function setActiveNavigation(containerId, linkSelector) {

    const container = document.getElementById(containerId);

    if (!container) {
        return;
    }

    const currentPage = window.location.pathname
        .split("/")
        .pop();

    const links = container.querySelectorAll(linkSelector);

    links.forEach(link => {

        const linkPage = new URL(
            link.getAttribute("href"),
            window.location.href
        ).pathname.split("/").pop();

        const isActive = linkPage === currentPage;

        link.classList.toggle("active", isActive);

        if (isActive) {

            link.setAttribute("aria-current", "page");

        } else {

            link.removeAttribute("aria-current");

        }

    });
}

/* ========================================
   共通コンポーネント初期化
======================================== */

document.addEventListener("DOMContentLoaded", async () => {

    // ヘッダー・サイドバー・設定ナビゲーション
    await Promise.all([

        loadComponent(
            "header",
            "../components/header.html"
        ),

        loadComponent(
            "sidebar",
            "../components/sidebar.html"
        ),

        loadComponent(
            "settingsNav",
            "../components/settings-nav.html"
        )

    ]);

    // サイドバーの現在位置
    setActiveNavigation(
        "sidebar",
        ".sidebar-nav a"
    );

    // 設定メニューの現在位置
    setActiveNavigation(
        "settingsNav",
        ".settings-nav-link"
    );

});

/* ========================================
   共通モーダル読み込み
======================================== */

async function loadModal(containerId, path) {

    const container = document.getElementById(containerId);

    if (!container) {
        throw new Error(
            `モーダル配置先がありません: ${containerId}`
        );
    }

    const response = await fetch(path, {
        credentials: "same-origin"
    });

    if (!response.ok) {
        throw new Error(
            `モーダル読み込み失敗: ${response.status}`
        );
    }

    container.innerHTML = await response.text();

    return container;
}

/* ========================================
   ヘッダー通知ベルの未読バッジ更新
======================================== */
async function updateHeaderNotificationBadge() {
    try {
        // バッジ要素がDOMに挿入されるまで最大数回待機（header.htmlの非同期読み込み対応）
        let badge = document.getElementById("headerNotificationBadge");
        for (let i = 0; i < 20 && !badge; i++) {
            await new Promise(resolve => setTimeout(resolve, 100));
            badge = document.getElementById("headerNotificationBadge");
        }
        if (!badge) return;

        const res = await fetch("../../backend/api_notifications.php");
        if (!res.ok) return;

        const data = await res.json();
        if (!Array.isArray(data)) return;

        const unreadCount = data.filter(n => !n.isRead).length;
        if (unreadCount > 0) {
            badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
            badge.style.display = "inline-flex";
        } else {
            badge.style.display = "none";
        }
    } catch (e) {
        // 未ログイン画面などでは何もしない
    }
}

document.addEventListener("DOMContentLoaded", updateHeaderNotificationBadge);

