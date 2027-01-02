
const express = require('express');
const router = express.Router();

const db = require('../utils/database');
const authenticate = require('../middlewares/auth.middleware');

console.log("Teaching Log routes loaded");

// Check user role
const isStaff = (req) => req.user.role === 'STAFF';
const isAdmin = (req) => req.user.role === 'ADMIN';


// =====================================================
// API 1: ADD TEACHING LOG
// POST /api/logs/add
// =====================================================

router.post("/logs/add", authenticate, (req, res) => {

    if (!isStaff(req)) {
        return res.status(403).json({
            status: 'error',
            message: 'Only staff can add teaching logs'
        });
    }

    const {
        scheduleId,
        topicsCovered,
        actualStartTime,
        actualEndTime,
        hoursCompleted,
        remarks
    } = req.body;

    if (
        !scheduleId ||
        !topicsCovered ||
        !actualStartTime ||
        !actualEndTime ||
        hoursCompleted === undefined ||
        hoursCompleted === null
    ) {
        return res.status(400).json({
            status: 'error',
            message: 'All required fields must be provided'
        });
    }

    if (
        actualEndTime <= actualStartTime ||
        !Number.isFinite(Number(hoursCompleted)) ||
        Number(hoursCompleted) <= 0
    ) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid session time or completed hours'
        });
    }

    const checkSql = `
        SELECT schedule_id
        FROM schedules
        WHERE schedule_id = ?
        AND staff_id = ?
    `;

    db.query(checkSql, [scheduleId, req.user.user_id], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: 'error',
                message: 'Database error'
            });
        }

        if (result.length === 0) {
            return res.status(403).json({
                status: 'error',
                message: 'Schedule not found or not assigned to you'
            });
        }

        const duplicateSql = `
            SELECT log_id
            FROM teaching_logs
            WHERE schedule_id = ?
        `;

        db.query(duplicateSql, [scheduleId], (err, existing) => {

            if (err) {
                return res.status(500).json({
                    status: 'error',
                    message: 'Database error'
                });
            }

            if (existing.length > 0) {
                return res.status(409).json({
                    status: 'error',
                    message: 'Teaching log already submitted'
                });
            }

            const insertSql = `
                INSERT INTO teaching_logs
                (
                    schedule_id,
                    topics_covered,
                    actual_start_time,
                    actual_end_time,
                    hours_completed,
                    remarks,
                    status
                )
                VALUES (?, ?, ?, ?, ?, ?, 'PENDING')
            `;

            db.query(
                insertSql,
                [
                    scheduleId,
                    topicsCovered,
                    actualStartTime,
                    actualEndTime,
                    hoursCompleted,
                    remarks || null
                ],
                (err, result) => {

                    if (err) {
                        console.log(err);

                        return res.status(500).json({
                            status: 'error',
                            message: 'Failed to submit teaching log'
                        });
                    }

                    return res.status(201).json({
                        status: 'success',
                        message: 'Teaching log submitted successfully',
                        logId: result.insertId
                    });
                }
            );
        });
    });
});


// =====================================================
// API 2: GET MY TEACHING LOGS
// GET /api/logs/my
// =====================================================

router.get("/logs/my", authenticate, (req, res) => {

    if (!isStaff(req)) {
        return res.status(403).json({
            status: 'error',
            message: 'Only staff can access their teaching logs'
        });
    }

    const sql = `
        SELECT tl.*
        FROM teaching_logs tl
        INNER JOIN schedules s
        ON tl.schedule_id = s.schedule_id
        WHERE s.staff_id = ?
        ORDER BY tl.log_id DESC
    `;

    db.query(sql, [req.user.user_id], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: 'error',
                message: 'Database error'
            });
        }

        return res.status(200).json({
            status: 'success',
            message: 'My teaching logs fetched successfully',
            data: result
        });
    });
});


// =====================================================
// API 3: GET ALL TEACHING LOGS
// GET /api/logs/all
// =====================================================

router.get("/logs/all", authenticate, (req, res) => {

    if (!isAdmin(req)) {
        return res.status(403).json({
            status: 'error',
            message: 'Only admin can view all teaching logs'
        });
    }

    const sql = `
        SELECT
            tl.*,
            s.staff_id
        FROM teaching_logs tl
        INNER JOIN schedules s
        ON tl.schedule_id = s.schedule_id
        ORDER BY tl.log_id DESC
    `;

    db.query(sql, (err, result) => {

        if (err) {
            return res.status(500).json({
                status: 'error',
                message: 'Database error'
            });
        }

        return res.status(200).json({
            status: 'success',
            message: 'All teaching logs fetched successfully',
            data: result
        });
    });
});


// =====================================================
// API 4: GET SINGLE TEACHING LOG
// GET /api/logs/:logId
// =====================================================

router.get("/logs/:logId", authenticate, (req, res) => {

    const { logId } = req.params;

    if (!/^\d+$/.test(logId)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid teaching log ID'
        });
    }

    const sql = `
        SELECT tl.*, s.staff_id
        FROM teaching_logs tl
        INNER JOIN schedules s
        ON tl.schedule_id = s.schedule_id
        WHERE tl.log_id = ?
    `;

    db.query(sql, [logId], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: 'error',
                message: 'Database error'
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Teaching log not found'
            });
        }

        const log = result[0];

        if (
            !isAdmin(req) &&
            (!isStaff(req) ||
             Number(log.staff_id) !== Number(req.user.user_id))
        ) {
            return res.status(403).json({
                status: 'error',
                message: 'You cannot access this teaching log'
            });
        }

        return res.status(200).json({
            status: 'success',
            message: 'Teaching log fetched successfully',
            data: log
        });
    });
});


// =====================================================
// API 5: UPDATE TEACHING LOG
// PUT /api/logs/:logId
// =====================================================

router.put("/logs/:logId", authenticate, (req, res) => {

    // Step 1: Check STAFF role
    if (!isStaff(req)) {
        return res.status(403).json({
            status: 'error',
            message: 'Only staff can update teaching logs'
        });
    }

    // Step 2: Get log ID
    const { logId } = req.params;

    if (!/^\d+$/.test(logId)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid teaching log ID'
        });
    }

    // Step 3: Get body data
    const {
        topicsCovered,
        actualStartTime,
        actualEndTime,
        hoursCompleted,
        remarks
    } = req.body;

    // Step 4: Validate fields
    if (
        !topicsCovered ||
        !actualStartTime ||
        !actualEndTime ||
        hoursCompleted === undefined ||
        hoursCompleted === null
    ) {
        return res.status(400).json({
            status: 'error',
            message: 'All required fields must be provided'
        });
    }

    // Step 5: Validate hours
    if (
        !Number.isFinite(Number(hoursCompleted)) ||
        Number(hoursCompleted) <= 0
    ) {
        return res.status(400).json({
            status: 'error',
            message: 'Hours completed must be greater than zero'
        });
    }

    // Step 6: Validate session time
    if (actualEndTime <= actualStartTime) {
        return res.status(400).json({
            status: 'error',
            message: 'Actual end time must be greater than start time'
        });
    }

    // Step 7: Check log ownership
    const checkSql = `
        SELECT
            tl.log_id,
            tl.status
        FROM teaching_logs tl
        INNER JOIN schedules s
        ON tl.schedule_id = s.schedule_id
        WHERE tl.log_id = ?
        AND s.staff_id = ?
    `;

    db.query(
        checkSql,
        [logId, req.user.user_id],
        (err, result) => {

            if (err) {
                console.log(err);

                return res.status(500).json({
                    status: 'error',
                    message: 'Database error while checking teaching log'
                });
            }

            // Step 8: Check log existence
            if (result.length === 0) {
                return res.status(404).json({
                    status: 'error',
                    message: 'Teaching log not found or you are not authorized'
                });
            }

            // Step 9: Get current status
            const currentStatus = String(result[0].status).toUpperCase();

            console.log("Teaching log status:", currentStatus);

            // Step 10: Allow only PENDING and REJECTED
            if (
                currentStatus !== 'PENDING' &&
                currentStatus !== 'REJECTED'
            ) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Approved logs cannot be updated'
                });
            }

            // Step 11: Update teaching log
            const updateSql = `
                UPDATE teaching_logs
                SET
                    topics_covered = ?,
                    actual_start_time = ?,
                    actual_end_time = ?,
                    hours_completed = ?,
                    remarks = ?,
                    status = 'PENDING',
                    rejection_reason = NULL,
                    reviewed_by = NULL,
                    reviewed_at = NULL
                WHERE log_id = ?
            `;

            const updateValues = [
                topicsCovered,
                actualStartTime,
                actualEndTime,
                Number(hoursCompleted),
                remarks || null,
                logId
            ];

            db.query(
                updateSql,
                updateValues,
                (err, updateResult) => {

                    if (err) {
                        console.log(err);

                        return res.status(500).json({
                            status: 'error',
                            message: 'Failed to update teaching log'
                        });
                    }

                    return res.status(200).json({
                        status: 'success',
                        message: 'Teaching log updated successfully and set to PENDING'
                    });
                }
            );
        }
    );
});



// =====================================================
// API 6: DELETE TEACHING LOG
// DELETE /api/logs/:logId
// =====================================================

router.delete("/logs/:logId", authenticate, (req, res) => {

    // Step 1: Check STAFF role
    if (!isStaff(req)) {
        return res.status(403).json({
            status: 'error',
            message: 'Only staff can delete teaching logs'
        });
    }

    // Step 2: Get log ID
    const { logId } = req.params;

    if (!/^\d+$/.test(logId)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid teaching log ID'
        });
    }

    // Step 3: Check log ownership and fetch status
    const checkSql = `
        SELECT
            tl.log_id,
            tl.status,
            s.staff_id
        FROM teaching_logs tl
        INNER JOIN schedules s
        ON tl.schedule_id = s.schedule_id
        WHERE tl.log_id = ?
        AND s.staff_id = ?
    `;

    db.query(
        checkSql,
        [logId, req.user.user_id],
        (err, result) => {

            // Step 4: Handle database error
            if (err) {
                console.log("Delete check error:", err);

                return res.status(500).json({
                    status: 'error',
                    message: 'Database error'
                });
            }

            // Step 5: Check whether log exists
            if (result.length === 0) {
                return res.status(404).json({
                    status: 'error',
                    message: 'Teaching log not found or not authorized'
                });
            }

            // Step 6: Debugging information
            const currentStatus = String(result[0].status).trim().toUpperCase();

            console.log("========== DELETE API DEBUG ==========");
            console.log("Logged-in user ID:", req.user.user_id);
            console.log("Requested log ID:", logId);
            console.log("Database record:", result[0]);
            console.log("Status from database:", currentStatus);
            console.log("======================================");

            console.log("Current status:", currentStatus);
            console.log("Is PENDING:", currentStatus === "PENDING");
            console.log("Is REJECTED:", currentStatus === "REJECTED");
            // Step 7: Allow only PENDING and REJECTED logs
            if (
                currentStatus !== 'PENDING' &&
                currentStatus !== 'REJECTED'
            ) {
                return res.status(400).json({
                    status: 'error',
                    message: 'Approved logs cannot be deleted'
                });
            }

            // Step 8: Delete teaching log
            const deleteSql = `
                DELETE FROM teaching_logs
                WHERE log_id = ?
            `;

            db.query(deleteSql, [logId], (err, deleteResult) => {

                if (err) {
                    console.log("Delete error:", err);

                    return res.status(500).json({
                        status: 'error',
                        message: 'Failed to delete teaching log'
                    });
                }

                if (deleteResult.affectedRows === 0) {
                    return res.status(404).json({
                        status: 'error',
                        message: 'Teaching log not found'
                    });
                }

                // Step 9: Success response
                return res.status(200).json({
                    status: 'success',
                    message: 'Teaching log deleted successfully'
                });
            });
        }
    );
});



// =====================================================
// API 7 & 8: ADMIN APPROVE / REJECT TEACHING LOG
// PUT /api/logs/:logId/review
// =====================================================

router.put("/logs/:logId/review", authenticate, (req, res) => {

    if (!isAdmin(req)) {
        return res.status(403).json({
            status: 'error',
            message: 'Only admin can review teaching logs'
        });
    }

    const { logId } = req.params;

    const { status, rejectionReason } = req.body;

    if (!/^\d+$/.test(logId)) {
        return res.status(400).json({
            status: 'error',
            message: 'Invalid teaching log ID'
        });
    }

    const reviewStatus = String(status || '').toUpperCase();

    if (
        reviewStatus !== 'APPROVED' &&
        reviewStatus !== 'REJECTED'
    ) {
        return res.status(400).json({
            status: 'error',
            message: 'Status must be approved or rejected'
        });
    }

    if (
        reviewStatus === 'REJECTED' &&
        (!rejectionReason || !rejectionReason.trim())
    ) {
        return res.status(400).json({
            status: 'error',
            message: 'Rejection reason is required'
        });
    }

    const checkSql = `
        SELECT log_id, status
        FROM teaching_logs
        WHERE log_id = ?
    `;

    db.query(checkSql, [logId], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: 'error',
                message: 'Database error'
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                status: 'error',
                message: 'Teaching log not found'
            });
        }

        const currentStatus = String(result[0].status).toUpperCase();

        if (currentStatus !== 'PENDING') {
            return res.status(400).json({
                status: 'error',
                message: 'Only pending logs can be reviewed'
            });
        }

        const updateSql = `
            UPDATE teaching_logs
            SET
                status = ?,
                rejection_reason = ?,
                reviewed_by = ?,
                reviewed_at = CURRENT_TIMESTAMP
            WHERE log_id = ?
        `;

        db.query(
            updateSql,
            [
                reviewStatus,
                reviewStatus === 'REJECTED' ? rejectionReason.trim() : null,
                req.user.user_id,
                logId
            ],
            (err) => {

                if (err) {
                    console.log(err);

                    return res.status(500).json({
                        status: 'error',
                        message: 'Failed to review teaching log'
                    });
                }

                return res.status(200).json({
                    status: 'success',
                    message: reviewStatus === 'APPROVED'
                        ? 'Teaching log approved successfully'
                        : 'Teaching log rejected successfully'
                });
            }
        );
    });
});


// =====================================================
// TEST ROUTE
// GET /api/test
// =====================================================

router.get("/test", (req, res) => {

    return res.status(200).json({
        status: 'success',
        message: 'Teaching Log router is working'
    });
});


module.exports = router;
