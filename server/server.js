require("dotenv").config();

const express = require("express");
const cors = require("cors");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Pool } = require("pg");

const app = express();
const port = process.env.PORT || 4000;
const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error("JWT_SECRET is missing from the .env file.");
}

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

const upload = multer({ dest: "uploads/" });

app.use(cors());
app.use(express.json());
app.use("/uploads", express.static("uploads"));

function createToken(user) {
  return jwt.sign(
    { id: user.id, name: user.name, email: user.email },
    jwtSecret,
    { expiresIn: "7d" }
  );
}

function requireLogin(request, response, next) {
  const token = request.headers.authorization?.replace("Bearer ", "");

  if (!token) {
    return response.status(401).json({ error: "Please log in first." });
  }

  try {
    request.user = jwt.verify(token, jwtSecret);
    next();
  } catch {
    response.status(401).json({ error: "Your login has expired. Please log in again." });
  }
}

async function createTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS found_items (
      id SERIAL PRIMARY KEY,
      title VARCHAR(120) NOT NULL,
      description TEXT,
      tags TEXT[] NOT NULL DEFAULT '{}',
      image_url TEXT,
      uploader_name VARCHAR(100) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'available',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(`
    ALTER TABLE found_items
    ADD COLUMN IF NOT EXISTS location VARCHAR(200);
  `);

  await pool.query(`
    ALTER TABLE found_items
    ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
  `);
}

app.post("/api/auth/signup", async (request, response) => {
  try {
    const { name, email, password } = request.body;

    if (!name || !email || !password) {
      return response.status(400).json({ error: "Please fill in every field." });
    }

    if (password.length < 6) {
      return response.status(400).json({ error: "Password must be at least 6 characters." });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email`,
      [name.trim(), email.trim().toLowerCase(), passwordHash]
    );

    const user = result.rows[0];
    response.status(201).json({ token: createToken(user), user });
  } catch (error) {
    if (error.code === "23505") {
      return response.status(409).json({ error: "An account with this email already exists." });
    }

    response.status(500).json({ error: error.message });
  }
});

app.post("/api/auth/login", async (request, response) => {
  try {
    const { email, password } = request.body;

    const result = await pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email.trim().toLowerCase()]
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return response.status(401).json({ error: "Incorrect email or password." });
    }

    response.json({
      token: createToken(user),
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.get("/api/health", async (request, response) => {
  try {
    const result = await pool.query("SELECT NOW() AS database_time");
    response.json({
      message: "Backend and ShaktiDB are connected!",
      ...result.rows[0],
    });
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.get("/api/items", async (request, response) => {
  try {
    const result = await pool.query(`
      SELECT
        f.id, f.title, f.description, f.location, f.tags, f.image_url,
        f.status, f.created_at,
        COALESCE(u.name, f.uploader_name) AS uploader_name
      FROM found_items f
      LEFT JOIN users u ON u.id = f.user_id
      WHERE f.status = 'available'
      ORDER BY f.created_at DESC
    `);

    response.json(result.rows);
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
});

app.post(
  "/api/items",
  requireLogin,
  upload.single("photo"),
  async (request, response) => {
    try {
      const { title, description, location } = request.body;
      const tags = request.body.tags ? JSON.parse(request.body.tags) : [];

      if (!title || !location) {
        return response.status(400).json({
          error: "Item name and location are required.",
        });
      }

      const imageUrl = request.file
        ? `${request.protocol}://${request.get("host")}/uploads/${request.file.filename}`
        : null;

      const result = await pool.query(
        `INSERT INTO found_items
          (title, description, location, tags, image_url, uploader_name, user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          title,
          description || "",
          location,
          tags,
          imageUrl,
          request.user.name,
          request.user.id,
        ]
      );

      response.status(201).json(result.rows[0]);
    } catch (error) {
      response.status(500).json({ error: error.message });
    }
  }
);

createTables()
  .then(() => {
    app.listen(port, () => {
      console.log(`Backend running at http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Could not connect to ShaktiDB:", error.message);
  });