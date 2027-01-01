
require("dotenv").config();

const express = require("express");

const app = express();

// 1. Middleware to display incoming requests
app.use((req, res, next) => {
    console.log("Incoming Request:", req.method, req.originalUrl);
    next();
});

// 2. Middleware to read JSON request body
app.use(express.json());

// 3. Authentication routes
const authRouter = require("./routes/auth.routes");
app.use("/api/auth", authRouter);

// 4. Teaching Log routes
const teachingLogRouter = require("./routes/teachingLog.routes");
app.use("/api", teachingLogRouter);

// 5. Course routes
const coursesRouter = require("./routes/courses.routes");
app.use("/api/courses", coursesRouter);

// 6. Test main server
app.get("/api/test-server", (req, res) => {
    res.status(200).json({
        status: "success",
        message: "Main server is working"
    });
});

// 7. Handle undefined routes
app.use((req, res) => {
    res.status(404).json({
        status: "error",
        message: "Route not found",
        requestedUrl: req.originalUrl
    });
});

// 8. Start server
const PORT = process.env.PORT || 4444;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});