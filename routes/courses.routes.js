
const express = require("express");
const router = express.Router();

const db = require("../utils/database");

const authMiddleware = require("../middlewares/auth.middleware");
const verifyAdmin = require("../middlewares/role.middleware");


// ==================================================
// API 1: POST - Add New Course
// ==================================================

router.post("/add", authMiddleware, verifyAdmin, (req, res) => {

    // 1. Get course details from request body
    const {
        courseName,
        description,
        startDate,
        endDate,
        totalPlannedHours,
        status
    } = req.body;


    // 2. Validate required fields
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


    // 3. Validate planned hours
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


    // 4. Validate course status
    const validStatuses = ["upcoming", "ongoing", "completed"];

    const courseStatus = status || "upcoming";

    if (!validStatuses.includes(courseStatus)) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course status"
        });
    }


    // 5. Validate dates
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


    // 6. Prepare INSERT query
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


    // 7. Execute INSERT query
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

    // 1. Prepare SELECT query
    const sql = "SELECT * FROM courses";


    // 2. Execute SELECT query
    db.query(sql, (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Error while fetching courses",
                error: err.message
            });
        }


        // 3. Send success response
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

    // 1. Get course ID from URL
    const courseId = req.params.courseId;


    // 2. Validate course ID
    if (
        !Number.isInteger(Number(courseId)) ||
        Number(courseId) <= 0
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course ID"
        });
    }


    // 3. Prepare SELECT query
    const sql = "SELECT * FROM courses WHERE course_id = ?";

    const values = [courseId];


    // 4. Execute SELECT query
    db.query(sql, values, (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Error while fetching course",
                error: err.message
            });
        }


        // 5. Check whether course exists
        if (result.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Course not found"
            });
        }


        // 6. Send success response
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

    // 1. Get course ID from URL
    const courseId = req.params.courseId;


    // 2. Get updated details from request body
    const {
        courseName,
        description,
        startDate,
        endDate,
        totalPlannedHours,
        status
    } = req.body;


    // 3. Validate course ID
    if (
        !Number.isInteger(Number(courseId)) ||
        Number(courseId) <= 0
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course ID"
        });
    }


    // 4. Validate required fields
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


    // 5. Validate planned hours
    if (
        !Number.isFinite(Number(totalPlannedHours)) ||
        Number(totalPlannedHours) <= 0
    ) {
        return res.status(400).json({
            status: "error",
            message: "Total planned hours must be greater than zero"
        });
    }


    // 6. Validate course status
    const validStatuses = ["upcoming", "ongoing", "completed"];

    if (!validStatuses.includes(status)) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course status"
        });
    }


    // 7. Validate dates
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


    // 8. Check whether course exists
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


        // 9. Prepare UPDATE query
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


        // 10. Execute UPDATE query
        db.query(sql, values, (err, updateResult) => {

            if (err) {
                return res.status(500).json({
                    status: "error",
                    message: "Error while updating course",
                    error: err.message
                });
            }


            // 11. Send success response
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

    // 1. Get course ID from URL
    const courseId = req.params.courseId;


    // 2. Validate course ID
    if (
        !Number.isInteger(Number(courseId)) ||
        Number(courseId) <= 0
    ) {
        return res.status(400).json({
            status: "error",
            message: "Invalid course ID"
        });
    }


    // 3. Check whether course exists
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


        // 4. Prepare DELETE query
        const sql = "DELETE FROM courses WHERE course_id = ?";


        // 5. Execute DELETE query
        db.query(sql, [courseId], (err, deleteResult) => {

            if (err) {
                return res.status(500).json({
                    status: "error",
                    message: "Error while deleting course",
                    error: err.message
                });
            }


            // 6. Send success response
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
