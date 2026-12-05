// Bảng ca kiểm dùng chung cho TS fold() (test-fold-parity) và SQL fold_text() (test-search-db): [đầu vào, kỳ vọng].
export const FOLD_CASES = [
  ["Sơn Tùng M-TP", "son tung m-tp"],
  ["Đặng Thái Sơn", "dang thai son"],
  ["ĐÔNG KIẾM EM", "dong kiem em"],
  ["Lạ Lùng", "la lung"],
  ["Vũ.", "vu."],
  ["  Hà   Nội  \t 2020 ", "ha noi 2020"],
  ["Beyoncé — Halo", "beyonce — halo"],
  ["Vũ Daọ", "vu dao"], // ký tự tổ hợp NFD (dấu rời)
  ["Nguyễn Ánh Dương", "nguyen anh duong"],
  ["Quốc Thiên (Remix)", "quoc thien (remix)"],
  ["đ Đ", "d d"],
  ["", ""],
  ["   ", ""],
  ["abc 123", "abc 123"],
];
