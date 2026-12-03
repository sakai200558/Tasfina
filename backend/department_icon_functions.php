
<?php

/* ========================================
   Tasfina 部門アイコン共通処理
   department_icon_functions.php
======================================== */

const DEPARTMENT_ICON_DIR =
    '/var/lib/tasfina/department_icons';

const DEPARTMENT_ICON_MAX_SIZE =
    5 * 1024 * 1024;

const DEPARTMENT_ICON_DEFAULT_COLOR =
    '#5085c5';


/* ========================================
   選択可能なBootstrap Icons
======================================== */

function getDepartmentAllowedIcons()
{
    return [
        'people-fill',
        'person-fill',
        'person-workspace',
        'code-slash',
        'code-square',
        'laptop',
        'pc-display',
        'display',
        'briefcase-fill',
        'building',
        'calendar-event-fill',
        'calendar-check-fill',
        'chat-dots-fill',
        'chat-left-text-fill',
        'star-fill',
        'heart-fill',
        'cup-hot-fill',
        'gear-fill',
        'flag-fill',
        'book-fill',
        'mortarboard-fill',
        'lightbulb-fill',
        'clipboard-check-fill',
        'check-circle-fill',
        'diagram-3-fill',
        'globe',
        'rocket-takeoff-fill',
        'palette-fill',
        'music-note-beamed',
        'camera-fill',
        'image-fill',
        'bell-fill',
        'folder-fill',
        'shield-fill',
        'tools',
        'trophy-fill',
        'house-fill',
        'clock-fill',
        'graph-up',
        'kanban-fill'
    ];
}


/* ========================================
   デフォルトアイコン
======================================== */

function getDefaultDepartmentIcon()
{
    return [
        'icon_type' => 'default',
        'icon_name' => null,
        'icon_color' => DEPARTMENT_ICON_DEFAULT_COLOR,
        'icon_image' => null,
        'icon_mime_type' => null
    ];
}


/* ========================================
   保存ファイル名の検証
======================================== */

function isValidDepartmentIconFilename($filename)
{
    return is_string($filename) &&
        preg_match(
            '/\A[a-f0-9]{48}\.(jpg|png|webp)\z/',
            $filename
        ) === 1;
}


/* ========================================
   画像削除
======================================== */

function deleteDepartmentIconImage($filename)
{
    if (!isValidDepartmentIconFilename($filename)) {
        return;
    }

    $path = DEPARTMENT_ICON_DIR . '/' . $filename;

    if (is_file($path) && !is_link($path)) {

        if (!unlink($path)) {

            error_log(
                '部門アイコン削除失敗: ' . $filename
            );
        }
    }
}


/* ========================================
   アップロード画像の保存
======================================== */

function saveDepartmentIconImage($file)
{
    if (
        !is_array($file) ||
        !isset($file['error']) ||
        is_array($file['error'])
    ) {
        throw new InvalidArgumentException(
            '画像データが正しくありません。'
        );
    }

    if ($file['error'] !== UPLOAD_ERR_OK) {

        throw new InvalidArgumentException(
            '画像のアップロードに失敗しました。'
        );
    }

    $tmpPath = $file['tmp_name'] ?? '';

    if (
        !is_string($tmpPath) ||
        !is_uploaded_file($tmpPath)
    ) {
        throw new InvalidArgumentException(
            'アップロード画像が正しくありません。'
        );
    }

    $size = filesize($tmpPath);

    if (
        $size === false ||
        $size <= 0 ||
        $size > DEPARTMENT_ICON_MAX_SIZE
    ) {
        throw new InvalidArgumentException(
            '画像は5MB以内にしてください。'
        );
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);

    $mimeType = $finfo->file($tmpPath);

    $allowedTypes = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp'
    ];

    if (!isset($allowedTypes[$mimeType])) {

        throw new InvalidArgumentException(
            'JPG・PNG・WebP形式の画像を選択してください。'
        );
    }

    $imageInfo = @getimagesize($tmpPath);

    if (
        $imageInfo === false ||
        ($imageInfo['mime'] ?? '') !== $mimeType
    ) {
        throw new InvalidArgumentException(
            '有効な画像ファイルではありません。'
        );
    }

    if (
        $imageInfo[0] > 4096 ||
        $imageInfo[1] > 4096 ||
        $imageInfo[0] <= 0 ||
        $imageInfo[1] <= 0
    ) {
        throw new InvalidArgumentException(
            '画像の縦横は4096px以内にしてください。'
        );
    }

    if (
        !is_dir(DEPARTMENT_ICON_DIR) ||
        !is_writable(DEPARTMENT_ICON_DIR)
    ) {
        throw new RuntimeException(
            '画像保存先を利用できません。'
        );
    }

    $extension = $allowedTypes[$mimeType];

    $filename =
        bin2hex(random_bytes(24)) .
        '.' .
        $extension;

    $savePath =
        DEPARTMENT_ICON_DIR . '/' . $filename;

    if (!move_uploaded_file($tmpPath, $savePath)) {

        throw new RuntimeException(
            '画像の保存に失敗しました。'
        );
    }

    if (!chmod($savePath, 0640)) {

        deleteDepartmentIconImage($filename);

        throw new RuntimeException(
            '画像の保存権限を設定できませんでした。'
        );
    }

    return [
        'icon_image' => $filename,
        'icon_mime_type' => $mimeType
    ];
}


/* ========================================
   アイコン設定の検証・生成

   default : デフォルト
   preset  : Bootstrap Icons
   image   : アップロード画像
======================================== */

function prepareDepartmentIcon(
    array $data,
    array $files,
    ?array $current = null
) {

    $current = $current ??
        getDefaultDepartmentIcon();

    $file = $files['icon_file'] ?? null;

    if (
        $file !== null &&
        (
            !is_array($file) ||
            !isset($file['error']) ||
            is_array($file['error'])
        )
    ) {
        throw new InvalidArgumentException(
            '画像データが正しくありません。'
        );
    }

    $hasUpload =
        $file !== null &&
        $file['error'] !== UPLOAD_ERR_NO_FILE;

    $iconType =
        $data['icon_type'] ??
        ($hasUpload ? 'image' : $current['icon_type']);

    if (
        !is_string($iconType) ||
        !in_array(
            $iconType,
            ['default', 'preset', 'image'],
            true
        )
    ) {
        throw new InvalidArgumentException(
            'アイコンの種類が正しくありません。'
        );
    }

    if ($hasUpload && $iconType !== 'image') {

        throw new InvalidArgumentException(
            '画像を登録する場合は画像モードを選択してください。'
        );
    }

    /* デフォルトアイコン */

    if ($iconType === 'default') {

        return getDefaultDepartmentIcon();
    }

    /* 背景色の確認 */

    $iconColor =
        $data['icon_color'] ??
        $current['icon_color'] ??
        DEPARTMENT_ICON_DEFAULT_COLOR;

    if (
        !is_string($iconColor) ||
        !preg_match(
            '/\A#[0-9a-fA-F]{6}\z/',
            $iconColor
        )
    ) {
        throw new InvalidArgumentException(
            'アイコンの背景色が正しくありません。'
        );
    }

    $iconColor = strtolower($iconColor);

    /* プリセットアイコン */

    if ($iconType === 'preset') {

        $iconName =
            $data['icon_name'] ??
            $current['icon_name'] ??
            '';

        if (
            !is_string($iconName) ||
            !in_array(
                $iconName,
                getDepartmentAllowedIcons(),
                true
            )
        ) {
            throw new InvalidArgumentException(
                '使用できないアイコンです。'
            );
        }

        return [
            'icon_type' => 'preset',
            'icon_name' => $iconName,
            'icon_color' => $iconColor,
            'icon_image' => null,
            'icon_mime_type' => null
        ];
    }

    /* 新しい画像を登録 */

    if ($hasUpload) {

        $image = saveDepartmentIconImage($file);

        return [
            'icon_type' => 'image',
            'icon_name' => null,
            'icon_color' => $iconColor,
            'icon_image' => $image['icon_image'],
            'icon_mime_type' =>
                $image['icon_mime_type']
        ];
    }

    /* 登録済み画像を維持 */

    if (
        $current['icon_type'] === 'image' &&
        isValidDepartmentIconFilename(
            $current['icon_image'] ?? null
        )
    ) {

        return [
            'icon_type' => 'image',
            'icon_name' => null,
            'icon_color' => $iconColor,
            'icon_image' => $current['icon_image'],
            'icon_mime_type' =>
                $current['icon_mime_type']
        ];
    }

    throw new InvalidArgumentException(
        'アイコン画像を選択してください。'
    );
}


/* ========================================
   アイコン情報をフロントエンド用に変換

   実際の保存ファイル名は返さない
======================================== */

function getDepartmentPublicIcon(array $department)
{
    $type = $department['icon_type'] ?? 'default';

    $name = $department['icon_name'] ?? null;

    $color = $department['icon_color'] ??
        DEPARTMENT_ICON_DEFAULT_COLOR;

    $filename = $department['icon_image'] ?? null;

    if (!preg_match('/\A#[0-9a-fA-F]{6}\z/', $color)) {

        $color = DEPARTMENT_ICON_DEFAULT_COLOR;
    }

    if (
        !in_array(
            $type,
            ['default', 'preset', 'image'],
            true
        ) ||
        (
            $type === 'preset' &&
            !in_array(
                $name,
                getDepartmentAllowedIcons(),
                true
            )
        ) ||
        (
            $type === 'image' &&
            !isValidDepartmentIconFilename($filename)
        )
    ) {

        $type = 'default';
    }

    $hasImage = $type === 'image';

    return [
        'icon_type' => $type,

        'icon_name' =>
            $type === 'preset' ? $name : null,

        'icon_color' => $color,

        'has_icon_image' => $hasImage,

        'icon_url' => $hasImage
            ? '../../backend/department_icon.php?dept_id=' .
                (int)$department['dept_id'] .
                '&v=' .
                hash('sha256', $filename)
            : null
    ];
}
