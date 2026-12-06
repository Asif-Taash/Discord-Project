# Pulse Community – Discord Benzeri Sohbet Platformu

Discord'dan esinlenen, gerçek zamanlı bir topluluk platformu: sunucular, yazılı ve sesli kanallar,
roller ve moderasyon. **Next.js** ve **FastAPI** ile geliştirilmiş full stack bir projedir.

## Özellikler

- **Hesaplar** – e-posta veya Google ile kayıt / giriş, profil fotoğrafı ve görünüm ayarları
- **Sunucular** – herkese açık veya özel sunucu oluşturma, davet bağlantıları, açık sunucuları keşfetme
- **Kanallar** – kategoriler, yazılı kanallar ve sesli kanallar
- **Gerçek zamanlı sohbet** – WebSocket üzerinden mesajlar ve çevrim içi durum (presence)
- **Sesli görüşme** – WebRTC ile sesli kanallar (sinyalleşmeyi backend yürütür: offer / answer / ICE candidate)
- **Roller ve yetkiler** – her sunucu için rol tabanlı erişim kontrolü (RBAC)
- **Moderasyon** – yasaklama (ban), susturma (mute) ve kullanıcı şikâyetleri
- **Arama** – kullanıcı ve mesaj aramak için API uç noktası (yalnızca üyesi olunan sunuculardaki mesajlar)

## Kullanılan teknolojiler

| Bölüm | Teknolojiler |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Backend | Python, FastAPI, SQLAlchemy, PostgreSQL |
| Gerçek zamanlı | WebSocket, WebRTC |
| Araçlar | Docker, Git |

Proje, yapay zekâ kodlama ajanı Claude Code ile geliştirildi; özellikleri ve mimariyi ben belirledim, uygulamayı ben test ettim.

## Proje yapısı

```
backend/    FastAPI uygulaması (api/, models/, schemas/, services/, websocket/) + Alembic migration'ları
frontend/   Next.js uygulaması (app/, components/, features/, hooks/, lib/)
```

## Yerelde çalıştırma

**Gereksinimler:** Python 3.12, Node.js 20+, Docker (PostgreSQL için)

**1. Veritabanı (PostgreSQL)**

```bash
docker run -d --name pulse-db -p 5432:5432 \
  -e POSTGRES_USER=discord -e POSTGRES_PASSWORD=discord123 -e POSTGRES_DB=discord_db \
  postgres:16
```

**2. Backend**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env              # JWT_SECRET değerini değiştirin
uvicorn app.main:app --reload     # http://localhost:8000  (sağlık kontrolü: /health)
```

İlk çalıştırmada tablolar otomatik oluşturulur (`AUTO_CREATE_TABLES=true`).
Google ile giriş için `.env` dosyasına `GOOGLE_CLIENT_ID` ve `GOOGLE_CLIENT_SECRET` eklenmelidir; e-posta ile giriş bunlar olmadan çalışır.

**3. Frontend**

```bash
cd frontend
cp .env.example .env.local        # backend adresi: http://localhost:8000/api
npm install
npm run dev                       # http://localhost:3000
```

Daha fazla ayrıntı: [backend/README.md](backend/README.md) · [frontend/README.md](frontend/README.md)
