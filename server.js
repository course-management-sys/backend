const express = require("express");
require("dotenv").config();

const app = express();

// Middleware to display incoming requests
app.use((req, res, next) => {
    console.log("Incoming Request:", req.method, req.originalUrl);
    next();
});

// Middleware to read JSON request body
app.use(express.json());

// Authentication routes
const authRouter = require("./routes/auth.routes");
app.use("/api/auth", authRouter);

// Staff routes
const staffRouter = require("./routes/staff.routes");
app.use("/api/staff", staffRouter);

// Course routes
const coursesRouter = require("./routes/courses.routes");
app.use("/api/courses", coursesRouter);

// Weekly Schedule routes
const weeklyScheduleRouter = require("./routes/weeklySchedule.routes");
app.use("/api/schedule/weekly", weeklyScheduleRouter);

// Dashboard routes
const dashboardRouter = require('./routes/dashboard.routes');
app.use('/api/dashboard', dashboardRouter);

// Teaching Log routes
const teachingLogRouter = require("./routes/teachingLog.routes");
app.use("/api", teachingLogRouter);

// Module routes
const moduleRouter = require("./routes/modules.routes");
app.use("/api/module", moduleRouter);

// Daily Schedule Management routes
const dailyScheduleRouter = require("./routes/schedule.routes");
app.use("/api/schedule", dailyScheduleRouter);

// Test main server
app.get("/api/test-server", (req, res) => {
    res.status(200).json({
        status: "success",
        message: "Main server is working"
    });
});

// Handle undefined routes
app.use((req, res) => {
    res.status(404).json({
        status: "error",
        message: "Route not found",
        requestedUrl: req.originalUrl
    });
});

// Start server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});