
const express = require("express");
require("dotenv").config();

const app = express();

app.use(express.json());

// Auth Routes
const authRouter = require("./routes/auth.routes");
app.use("/api/auth", authRouter);

// Staff Routes
const staffRouter = require("./routes/staff.routes");
app.use("/api/staff", staffRouter);

// Course Routes
const courseRouter = require("./routes/courses.routes");
app.use("/api/course", courseRouter);

//Weekly schedule Routes
const weeklyScheduleRouter = require("./routes/weeklySchedule.routes");
app.use("/api/schedule/weekly", weeklyScheduleRouter);

const dashboardRouter = require('./routes/dashboard.routes');
app.use('/api/dashboard', dashboardRouter);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
