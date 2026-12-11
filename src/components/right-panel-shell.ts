/**
 * Khung dùng chung cho các panel bên phải (Now playing / Lyrics / Queue / Add to playlist).
 *  - ≥ 1280px (laptop, iPad Pro ngang): cột 22rem nằm cạnh nội dung như cũ.
 *  - 768–1279px (iPad): lớp phủ bên phải, đè lên nội dung (không bóp nhỏ trang); cha `relative` là vùng nội dung giữa header và player.
 *  - < 768px (iPhone): toàn màn hình, nằm trên thanh tab + mini player; chừa vùng tai thỏ / thanh home.
 * Dùng biến thể dải (`md:max-xl:`) thay vì `max-*` chồng nhau để các mức không giẫm lên nhau.
 */
export const RIGHT_PANEL =
  "flex flex-col overflow-hidden rounded-lg bg-panel animate-[slide-in_0.25s_ease-out] " +
  "xl:w-[22rem] xl:shrink-0 " +
  "md:max-xl:absolute md:max-xl:top-0 md:max-xl:right-2 md:max-xl:bottom-2 md:max-xl:z-20 md:max-xl:w-96 md:max-xl:max-w-[calc(100%-1rem)] md:max-xl:shadow-2xl md:max-xl:shadow-black " +
  "max-md:fixed max-md:inset-0 max-md:z-[45] max-md:rounded-none max-md:pt-[env(safe-area-inset-top)] max-md:pb-[env(safe-area-inset-bottom)]";
