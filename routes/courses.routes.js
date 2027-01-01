
const express = require("express");
const router = express.Router();

const db = require("../utils/database");

const authMiddleware = require("../middlewares/auth.middleware");
const verifyAdmin = require("../middlewares/role.middleware");

console.log("Course routes loaded successfully");

// ==================================================
// API 1: POST - Add New Course
// ==================================================

router.post("/add", authMiddleware, verifyAdmin, (req, res) => {

    const {
        courseName,
        description,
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
    const plannedHours = Number(totalPlannedHours);

    if (!Number.isFinite(plannedHours) || plannedHours <= 0) {
        return res.status(400).json({
            status: "error",
            message: "Total planned hours must be greater than zero"
        });
    }

    // Validate status
    const validStatuses = ["upcoming", "ongoing", "completed"];
    const courseStatus = status || "upcoming";

    if (!validStatuses.includes(courseStatus)) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course status"
        });
    }

    // Validate dates
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (
        isNaN(start.getTime()) ||
        isNaN(end.getTime()) ||
        end < start
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid dates. End date must be after or equal to start date."
        });
    }

    // INSERT query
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
        description || null,
        startDate,
        endDate,
        plannedHours,
        courseStatus
    ];

    db.query(sql, values, (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Error while adding course",
                error: err.message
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
            return res.status(500).json({
                status: "error",
                message: "Error while fetching courses",
                error: err.message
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

    const courseId = req.params.courseId;

    // Validate course ID
    if (
        !Number.isInteger(Number(courseId)) ||
        Number(courseId) <= 0
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course ID"
        });
    }

    const sql = "SELECT * FROM courses WHERE course_id = ?";

    db.query(sql, [courseId], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Error while fetching course",
                error: err.message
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
        description,
        startDate,
        endDate,
        totalPlannedHours,
        status
    } = req.body;

    // Validate course ID
    if (
        !Number.isInteger(Number(courseId)) ||
        Number(courseId) <= 0
    ) {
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

    const plannedHours = Number(totalPlannedHours);

    if (!Number.isFinite(plannedHours) || plannedHours <= 0) {
        return res.status(400).json({
            status: "error",
            message: "Total planned hours must be greater than zero"
        });
    }

    // Validate status
    const validStatuses = ["upcoming", "ongoing", "completed"];

    if (!validStatuses.includes(status)) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course status"
        });
    }

    // Validate dates
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (
        isNaN(start.getTime()) ||
        isNaN(end.getTime()) ||
        end < start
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
            return res.status(500).json({
                status: "error",
                message: "Error while checking course",
                error: err.message
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Course not found"
            });
        }

        // UPDATE query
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
            description || null,
            startDate,
            endDate,
            plannedHours,
            status,
            courseId
        ];

        db.query(sql, values, (err, updateResult) => {

            if (err) {
                return res.status(500).json({
                    status: "error",
                    message: "Error while updating course",
                    error: err.message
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
                    totalPlannedHours: plannedHours,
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
    if (
        !Number.isInteger(Number(courseId)) ||
        Number(courseId) <= 0
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course ID"
        });
    }

    // DELETE query
    const sql = "DELETE FROM courses WHERE course_id = ?";

    db.query(sql, [courseId], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Error while deleting course",
                error: err.message
            });
        }

        if (result.affectedRows === 0) {
            return res.status(404).json({
                status: "error",
                message: "Course not found"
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


// ==================================================
// EXPORT ROUTER
// ==================================================

module.exports = router;
