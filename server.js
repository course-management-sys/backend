const express = require("express");

const app = express();

app.use(express.json());

const authRouter = require("./routes/auth.routes");
app.use("/api/auth", authRouter);

const staffRouter = require("./routes/staff.routes");
app.use("/api/staff", staffRouter);

const scheduleRouter = require("./routes/schedule.routes");
app.use("/api/schedule", scheduleRouter);

const PORT = process.env.PORT || 5000;
app.listen(PORT, ()=> {
    console.log(`server is running on port ${process.env.PORT}`);
})

