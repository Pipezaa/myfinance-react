# คู่มือใช้งาน / Deploy (MyWealth React)

ไฟล์นี้เขียนสำหรับการทำงานจริงบนเครื่อง Windows ของคุณ อ่านทีละขั้นได้เลย

---

## 1. สิ่งที่ต้องมี

- Node.js เวอร์ชัน 20 ขึ้นไป (แนะนำ 22)
- npm (มาพร้อม Node)
- Git (ถ้าจะใช้ GitHub)
- บัญชี Cloudflare Pages (สำหรับ deploy)
- บัญชี Google ที่มี Apps Script backend เดิม

ตรวจเวอร์ชัน:

```powershell
node --version
npm --version
git --version
```

ถ้า `git` ยังไม่มี ให้ติดตั้งจาก https://git-scm.com/download/win แล้วเปิด terminal ใหม่

---

## 2. เริ่มใช้งานในเครื่อง

```powershell
cd C:\myfinance-react
npm install
npm run dev
```

เปิด http://localhost:5173

- หน้า Login ใช้รหัสผ่านเดียวกับแอปเดิม
- ปุ่ม “ทดลองใช้ด้วยข้อมูลตัวอย่าง (ออฟไลน์)” ใช้ demo mode ไม่แตะข้อมูลจริง

หยุด dev server: กด `Ctrl + C` ใน terminal

---

## 3. ก่อน deploy ทุกครั้ง

```powershell
cd C:\myfinance-react
npm run lint
npm test
npm run build
```

ถ้าทั้ง 3 คำสั่งผ่าน แปลว่าโค้ดพร้อม deploy

สร้าง zip สำหรับ Cloudflare Pages:

```powershell
npm run zip:pages
```

ไฟล์จะอยู่ที่ `C:\myfinance-react\myfinance-react-pages.zip`
สคริปต์จะตรวจให้อัตโนมัติว่า path ใน zip ใช้ `/` ไม่ใช่ `\`

---

## 4. Deploy ขึ้น Cloudflare Pages

### วิธี A: อัปโหลด zip (ง่ายที่สุด)

1. เข้า https://dash.cloudflare.com → Workers & Pages
2. เลือกโปรเจกต์ Pages ของแอปนี้ (อย่าสร้างทับโปรเจกต์เดิมถ้าต้องการ URL ใหม่)
3. กด **Create deployment** / **Upload assets**
4. เลือกไฟล์ `myfinance-react-pages.zip`
5. กด Deploy แล้วรอสถานะ Success
6. เปิด URL ของโปรเจกต์ เช่น `https://ชื่อโปรเจกต์.pages.dev`

หลัง deploy ให้กด `Ctrl + F5` หนึ่งครั้งถ้าเห็นหน้าเก่า

### วิธี B: เชื่อม GitHub (แนะนำระยะยาว)

เมื่อเชื่อม repo แล้ว ทุกครั้งที่ push Cloudflare จะ build ให้เอง:

1. push โค้ดขึ้น GitHub (ดูข้อ 5)
2. Cloudflare Pages → Create application → Connect to Git
3. เลือก repo
4. ตั้งค่า:
   - Framework preset: `Vite`
   - Build command: `npm run build`
   - Build output directory: `dist`
5. Save and Deploy

---

## 4.1 หลัง deploy: Service Worker / ไอคอนแท็บ

- ทุกครั้งที่ `npm run build` ระบบจะ stamp เลข version ลง `dist/sw.js` อัตโนมัติ
  ทำให้ browser เห็นว่า service worker เปลี่ยนและโหลด shell ใหม่
- ผู้ใช้ที่เปิดแอปค้างไว้อาจต้อง reload 1 ครั้งเพื่อรับเวอร์ชันใหม่
- ไอคอนแท็บใช้ไฟล์ `public/icons/icon-16.png` / `icon-32.png` (โลโก้กระเป๋าเงิน)
  ถ้ายังเห็นไอคอนเก่า ให้กด `Ctrl + F5` หรือปิดแท็บแล้วเปิดใหม่ (browser cache favicon ค่อนข้างนาน)

---

## 5. ตั้งค่า GitHub ทีละขั้น

เปิด PowerShell ที่ `C:\myfinance-react` แล้วทำตามลำดับ:

```powershell
git init
git add .
git commit -m "Initial commit"
```

สร้าง repo ใหม่บน https://github.com/new (ไม่ต้องติ๊ก README) แล้วคัดลอก URL มาใช้:

```powershell
git branch -M main
git remote add origin https://github.com/<ชื่อคุณ>/<ชื่อ-repo>.git
git push -u origin main
```

ถ้าถามรหัส ให้ใช้ Personal Access Token (GitHub → Settings → Developer settings → Tokens) แทนรหัสผ่าน

หลังจากนี้ ทุกครั้งที่แก้โค้ด:

```powershell
git add .
git commit -m "อธิบายสิ่งที่แก้"
git push
```

---

## 6. CI ที่เตรียมไว้ให้

ไฟล์ `.github/workflows/ci.yml` จะรันอัตโนมัติเมื่อ push:

- `npm ci`
- `npm run lint`
- `npm test`
- `npm run build`

ดูผลได้ที่แท็บ **Actions** ของ repo บน GitHub

ถ้าอยากให้ deploy อัตโนมัติด้วย GitHub Actions เพิ่มเติม ต้องสร้าง secrets ใน repo:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

แล้วเพิ่ม workflow ที่รัน `npx wrangler pages deploy dist --project-name=<ชื่อโปรเจกต์>`
(ยังไม่เปิดใช้ไว้ เพราะต้องใช้ token ของคุณเอง)

---

## 7. สำรองข้อมูลก่อนแก้อะไรสำคัญ

### Google Sheet

1. เปิด Google Sheet ของแอป
2. File → Make a copy
3. เก็บไฟล์สำรองไว้ (ตั้งชื่อเช่น `MyFinance-backup-2026-12-16`)

### Apps Script

1. เปิด editor ของ Apps Script
2. Deploy → Manage deployments
3. จดเลข version ที่ใช้งานอยู่
4. ถ้าจะแก้ backend ให้สร้าง New deployment ใหม่ ไม่ทับอันเดิม

---

## 8. แก้ API URL / Worker URL

ค่าเริ่มต้นอยู่ใน `src/lib/api.ts` แต่แนะนำให้ใช้ `.env`:

```powershell
copy .env.example .env
notepad .env
```

แก้ค่า:

```env
VITE_API_URL=https://script.google.com/macros/s/.../exec
VITE_WORKER_URL=https://myfinapi.pipezaa.workers.dev
```

หลังแก้ `.env` ต้อง `npm run build` ใหม่ทุกครั้ง (ค่า env ถูกฝังตอน build)

---

## 9. อาการที่พบบ่อย

### เปิดแอปตอนออฟไลน์

- ตัวแอป (หน้า login / หน้าจอ) เปิดได้จาก service worker
- ข้อมูลที่เคยโหลดจะแสดงจาก IndexedDB
- แต่ **การบันทึกจะถูกบล็อก** จนกว่าจะต่ออินเทอร์เน็ต (เพื่อกันข้อมูลซ้ำ/หาย)
- เมื่อกลับมาออนไลน์ ระบบจะซิงค์เฉพาะรายการที่เปลี่ยนแปลง (delta sync)

### ขึ้นแถบ “ออฟไลน์อยู่ — ยังบันทึกข้อมูลไม่ได้”

- แอปยังดูข้อมูลได้ แต่จะไม่บันทึกข้อมูลใหม่ชั่วคราว
- ต่ออินเทอร์เน็ตแล้วรอสักครู่ ระบบจะซิงค์เอง
- ถ้ายังไม่หาย กด “ลองซิงค์ใหม่” หรือ reload หน้า

### ขึ้น “ซิงค์ไม่สำเร็จ”

- กดปุ่ม “ลองซิงค์ใหม่”
- ตรวจว่า Apps Script / Worker ยังใช้งานได้
- ถ้าเพิ่ง deploy Worker ใหม่ ให้รอ 1–2 นาที

### หน้าเว็บขาว / ขึ้น “เกิดข้อผิดพลาดในหน้านี้”

- กด “ลองอีกครั้ง”
- ถ้ายังไม่หาย กด “โหลดหน้าใหม่”
- ถ้ายังไม่หายอีก กด “ล้างแคชในเครื่องแล้วโหลดใหม่” (ข้อมูลบน Google Sheet ไม่หาย)

### ข้อมูลที่เพิ่งบันทึกไม่ขึ้น

- ดูสถานะมุมขวาบน: ต้องเป็น “ซิงค์แล้ว”
- ถ้าเป็น “กำลังบันทึก…” ให้รอจนเสร็จ (อาจใช้เวลาหลายวินาทีถ้าข้อมูลเยอะ)
- ถ้าเป็น “ซิงค์ไม่สำเร็จ” ให้กดลองใหม่

---

## 10. Checklist ก่อน deploy

- [ ] `npm run lint` ผ่าน
- [ ] `npm test` ผ่าน
- [ ] `npm run build` ผ่าน
- [ ] `npm run zip:pages` สร้าง zip สำเร็จ
- [ ] สำรอง Google Sheet แล้ว
- [ ] อัปโหลด zip ขึ้น Cloudflare Pages
- [ ] เปิดเว็บจริง ทดสอบ login + เพิ่ม/แก้รายการ 1 ครั้ง
- [ ] ตรวจสถานะ “ซิงค์แล้ว”
