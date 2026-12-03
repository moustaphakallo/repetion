const jwt = require("jsonwebtoken");
const SECRET = process.env.JWT_SECRET || "change-moi-en-production";

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Non connecté" });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Session invalide" });
  }
}

module.exports = { auth, SECRET };
