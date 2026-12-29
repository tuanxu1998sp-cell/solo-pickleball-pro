# Solo Pickleball Pro 2D

Game Solo Pickleball 2D góc nhìn Top-Down viết bằng HTML5 Canvas + JavaScript thuần, hỗ trợ cả **Desktop** và **Mobile Portrait**.

## Tính năng nổi bật
- **Chế độ 1v1 Đối Kháng (vs AI)** với 3 độ khó (`Dễ` / `Vừa` / `Khó`) & **Chế độ Đánh Tường (Wall Drill)**.
- **Luật Pickleball chuẩn thi đấu**: Non-Volley Zone (Kitchen Fault theo vị trí chân), giao bóng chéo ô, luật 2 lần nảy (Two-Bounce Rule), chạm lưới (Net Cord & Net Fault).
- **2 Nhân vật đầy đủ & Hệ thống Thể lực chung** (hồi 100% mỗi điểm mới).
- **6 Skill đánh bóng (`Space`, `Q`, `W`, `E`, `R`, `F`)** có **đè giữ nạp lực** (cả lúc giao bóng lẫn trong pha bóng), **Smart Auto-Target** tự chọn điểm rơi thông minh và **Ma trận Khắc chế Skill**.
- **Tối ưu Mobile Portrait**: Không cuộn trang, thanh thể lực trên sân, cụm D-Pad + **Tự chạy đón bóng thông minh** bên trái, lưới 6 nút Skill 2×3 bên phải.

## Tự động cập nhật (CI/CD)
Mỗi lần push code mới lên nhánh `main`:
```bash
git add .
git commit -m "Cap nhat tinh nang moi"
git push
```
- **Vercel / Netlify**: Tự động build & deploy trong ~10 giây.
- **GitHub Pages**: Workflow `.github/workflows/deploy-pages.yml` tự động cập nhật bản mới lên link GitHub Pages.
