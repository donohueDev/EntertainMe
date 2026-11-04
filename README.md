# 🎬 entertainME

**entertainME** is a full-stack web application designed to help users **track, review, and organize** all forms of media they consume — including **video games, movies, TV shows, and anime**. With a clean, responsive UI and robust backend, entertainME aims to be your digital media hub.

## 🧰 Tech Stack

### 🔧 Backend

- **Node.js** + **Express**
- **PostgreSQL**
- **JWT** for authentication
- **RESTful API** design
- **TypeScript**

### 🎨 Frontend

- **React**
- **React Router**
- **Axios** for API/HTTP requests
- **Material-UI** for UI components and styling

### 🐳 DevOps (Planned)

- **Docker** for containerization
- **AWS** for cloud deployment (ECS, S3, RDS, etc.)

---

## 🗂 Features

- ✅ User authentication
- 🎮 Track **games** and **anime**
- 📝 Leave Ratings
- 📊 Visual user dashboard
- 🔍 Filter & search functionality
- 📌 "To Watch/Play" list and "Completed" list
- 📱 Fully responsive design

## Planned Features

- Profile management (Banner/Bio/Deletion)
- Leave reviews/notes
- More content (**movies** and **shows** to be added later)
- Video previews of selected title (currently available for anime)
- Personalized recommendations
- Conversion to social platform

---

## 🚀 Getting Started

### Prerequisites

- Node.js & npm
- postgreSQL
- Docker (optional for development)
- AWS account (for future deployment)

### Clone the Repository

```bash
git clone https://github.com/donohuedev/entertainME.git
cd entertainME
```

## Run with Docker

Start the frontend, API, and PostgreSQL database from the repository root:

```bash
docker compose up --build
```

Open http://localhost:3000. The frontend proxies API requests to the backend container. To use your own configuration, copy `.env.example` to `.env` and set the required API keys and secrets; `TURNSTILE_SECRET_KEY` defaults to Cloudflare's public test key for local use.

Stop the containers with `docker compose down`. The PostgreSQL data volume is preserved; `docker compose down -v` removes it.
