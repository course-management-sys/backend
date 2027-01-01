
const express = require("express");
const router = express.Router();

const db = require("../utils/database");

const authMiddleware = require("../middlewares/auth.middleware");
const verifyAdmin = require("../middlewares/role.middleware");


// Date validation function
const isValidDate = (date) => {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
    }

    const parsedDate = new Date(date + "T00:00:00Z");

    return !isNaN(parsedDate.getTime()) &&
        parsedDate.toISOString().slice(0, 10) === date;
};

// ==================================================
// API 1: POST - Add New Course
// ==================================================

router.post("/add", authMiddleware, verifyAdmin, (req, res) => {

    const {
        courseName,
        description = null,
        startDate,
        endDate,
        totalPlannedHours,
        status
    } = req.body;

    // Validate required fields
    if (
        !courseName ||
        !startDate ||
        !endDate ||
        totalPlannedHours === undefined ||
        totalPlannedHours === null ||
        totalPlannedHours === ""
    ) {
        return res.status(400).json({
            status: "error",
            message: "Required course fields are missing"
        });
    }

    // Validate planned hours
    if (
        !Number.isFinite(Number(totalPlannedHours)) ||
        Number(totalPlannedHours) <= 0
    ) {
        return res.status(400).json({
            status: "error",
            message: "Total planned hours must be greater than zero"
        });
    }

    const plannedHours = Number(totalPlannedHours);

    // Validate course status
    const validStatuses = ["upcoming", "ongoing", "completed"];
    const courseStatus = status || "upcoming";

    if (!validStatuses.includes(courseStatus)) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course status"
        });
    }

    // Validate dates
    if (
        !isValidDate(startDate) ||
        !isValidDate(endDate) ||
        endDate < startDate
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid dates. End date must be after or equal to start date."
        });
    }

    // Prepare INSERT query
    const sql = `
        INSERT INTO courses
        (
            course_name,
            description,
            start_date,
            end_date,
            total_planned_hours,
            status
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `;

    const values = [
        courseName,
        description,
        startDate,
        endDate,
        plannedHours,
        courseStatus
    ];

    // Execute INSERT query
    db.query(sql, values, (err, result) => {

        if (err) {
            console.error("Add course error:", err);

            return res.status(500).json({
                status: "error",
                message: "Error while adding course"
            });
        }

        return res.status(201).json({
            status: "success",
            message: "Course added successfully",
            data: {
                courseId: result.insertId,
                courseName,
                description,
                startDate,
                endDate,
                totalPlannedHours: plannedHours,
                status: courseStatus
            }
        });

    });

});


// ==================================================
// API 2: GET - Get All Courses
// ==================================================

router.get("/all", authMiddleware, (req, res) => {

    const sql = "SELECT * FROM courses";

    db.query(sql, (err, result) => {

        if (err) {
            console.error("Get all courses error:", err);

            return res.status(500).json({
                status: "error",
                message: "Error while fetching courses"
            });
        }

        return res.status(200).json({
            status: "success",
            message: "Courses fetched successfully",
            data: result
        });

    });

});


// ==================================================
// API 3: GET - Get Course By ID
// ==================================================

router.get("/:courseId", authMiddleware, (req, res) => {

    const courseId = req.params.courseId;4

    // Validate course ID
    if (
        !/^[1-9]\d*$/.test(courseId)
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course ID"
        });
    }

    const sql = "SELECT * FROM courses WHERE course_id = ?";

    db.query(sql, [courseId], (err, result) => {

        if (err) {
            console.error("Get course error:", err);

            return res.status(500).json({
                status: "error",
                message: "Error while fetching course"
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Course not found"
            });
        }

        return res.status(200).json({
            status: "success",
            message: "Course fetched successfully",
            data: result[0]
        });

    });

});


// ==================================================
// API 4: PUT - Update Course
// ==================================================

router.put("/:courseId", authMiddleware, verifyAdmin, (req, res) => {

    const courseId = req.params.courseId;

    const {
        courseName,
        description = null,
        startDate,
        endDate,
        totalPlannedHours,
        status
    } = req.body;

    // Validate course ID
    if (!/^[1-9]\d*$/.test(courseId)) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course ID"
        });
    }

    // Validate required fields
    if (
        !courseName ||
        !startDate ||
        !endDate ||
        totalPlannedHours === undefined ||
        totalPlannedHours === null ||
        totalPlannedHours === ""
    ) {
        return res.status(400).json({
            status: "error",
            message: "Required course fields are missing"
        });
    }

    // Validate planned hours
    if (
        !Number.isFinite(Number(totalPlannedHours)) ||
        Number(totalPlannedHours) <= 0
    ) {
        return res.status(400).json({
            status: "error",
            message: "Total planned hours must be greater than zero"
        });
    }

    // Validate course status
    const validStatuses = ["upcoming", "ongoing", "completed"];

    if (!validStatuses.includes(status)) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course status"
        });
    }

    // Validate dates
    if (
        !isValidDate(startDate) ||
        !isValidDate(endDate) ||
        endDate < startDate
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid dates. End date must be after or equal to start date."
        });
    }

    // Check whether course exists
    const checkSql = "SELECT * FROM courses WHERE course_id = ?";

    db.query(checkSql, [courseId], (err, result) => {

        if (err) {
            console.error("Check course error:", err);

            return res.status(500).json({
                status: "error",
                message: "Error while checking course"
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Course not found"
            });
        }

        // Prepare UPDATE query
        const sql = `
            UPDATE courses
            SET
                course_name = ?,
                description = ?,
                start_date = ?,
                end_date = ?,
                total_planned_hours = ?,
                status = ?
            WHERE course_id = ?
        `;

        const values = [
            courseName,
            description,
            startDate,
            endDate,
            Number(totalPlannedHours),
            status,
            courseId
        ];

        db.query(sql, values, (err, updateResult) => {

            if (err) {
                console.error("Update course error:", err);

                return res.status(500).json({
                    status: "error",
                    message: "Error while updating course"
                });
            }

            return res.status(200).json({
                status: "success",
                message: "Course updated successfully",
                data: {
                    courseId: Number(courseId),
                    courseName,
                    description,
                    startDate,
                    endDate,
                    totalPlannedHours: Number(totalPlannedHours),
                    status
                }
            });

        });

    });

});


// ==================================================
// API 5: DELETE - Delete Course
// ==================================================

router.delete("/:courseId", authMiddleware, verifyAdmin, (req, res) => {

    const courseId = req.params.courseId;

    // Validate course ID
    if (!/^[1-9]\d*$/.test(courseId)) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course ID"
        });
    }

    // Check whether course exists
    const checkSql = "SELECT * FROM courses WHERE course_id = ?";

    db.query(checkSql, [courseId], (err, result) => {

        if (err) {
            console.error("Check course before delete error:", err);

            return res.status(500).json({
                status: "error",
                message: "Error while checking course"
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Course not found"
            });
        }

        // Prepare DELETE query
        const sql = "DELETE FROM courses WHERE course_id = ?";

        db.query(sql, [courseId], (err, deleteResult) => {

            if (err) {

                if (err.code === "ER_ROW_IS_REFERENCED_2") {
                    return res.status(409).json({
                        status: "error",
                        message: "Cannot delete course because modules or schedules are associated with it"
                    });
                }

                console.error("Delete course error:", err);

                return res.status(500).json({
                    status: "error",
                    message: "Error while deleting course"
                });
            }

            return res.status(200).json({
                status: "success",
                message: "Course deleted successfully",
                data: {
                    courseId: Number(courseId)
                }
            });

        });

    });

});


// ==================================================
// EXPORT ROUTER
// ==================================================

module.exports = router;
