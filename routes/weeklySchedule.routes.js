
const express = require("express");
const router = express.Router();

const db = require("../utils/database");
const authMiddleware = require("../middlewares/auth.middleware");
const verifyAdmin = require("../middlewares/role.middleware");

router.post("/add", authMiddleware, verifyAdmin, (req, res) => {

    const {
        courseId,
        moduleId,
        startDate,
        endDate,
        workingDays,
        sessions
    } = req.body;

    // 1. Validate required fields

    if (
        courseId === undefined ||
        moduleId === undefined ||
        !startDate ||
        !endDate ||
        workingDays === undefined ||
        sessions === undefined
    ) {
        return res.status(400).json({
            message: "All fields are required"
        });
    }

    // 2. Validate courseId and moduleId

    if (
        !Number.isInteger(Number(courseId)) ||
        Number(courseId) <= 0 ||
        !Number.isInteger(Number(moduleId)) ||
        Number(moduleId) <= 0
    ) {
        return res.status(400).json({
            message: "Invalid courseId or moduleId"
        });
    }

    // 3. Validate dates

    const isValidDate = (date) => {

        if (
            typeof date !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(date)
        ) {
            return false;
        }

        const parsed = new Date(date + "T00:00:00Z");

        return !isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(startDate) || !isValidDate(endDate)) {
        return res.status(400).json({
            message: "Invalid date format. Use YYYY-MM-DD"
        });
    }

    const start = new Date(startDate + "T00:00:00Z");
    const end = new Date(endDate + "T00:00:00Z");

    const difference = (end - start) / (1000 * 60 * 60 * 24);

    if (difference < 0) {
        return res.status(400).json({
            message: "endDate cannot be before startDate"
        });
    }

    // Documentation: maximum seven consecutive calendar days

    if (difference > 6) {
        return res.status(400).json({
            message: "Weekly schedule cannot exceed seven consecutive days"
        });
    }

    // 4. Validate workingDays

    const validDays = [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday"
    ];

    if (
        !Array.isArray(workingDays) ||
        workingDays.length === 0 ||
        !workingDays.every(day => validDays.includes(day)) ||
        new Set(workingDays).size !== workingDays.length
    ) {
        return res.status(400).json({
            message: "Invalid workingDays"
        });
    }

    // 5. Validate sessions

    if (!Array.isArray(sessions) || sessions.length === 0) {
        return res.status(400).json({
            message: "At least one session is required"
        });
    }

    const sessionTypeMap = {
        theory: "THEORY",
        lab: "PRACTICAL"
    };

    const isValidTime = (time) => {
        return typeof time === "string" &&
            /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time);
    };

    const toSeconds = (time) => {
        const parts = time.split(":").map(Number);

        return parts[0] * 3600 +
            parts[1] * 60 +
            (parts[2] || 0);
    };

    for (const session of sessions) {

        if (
            !session ||
            typeof session !== "object" ||
            !Array.isArray(session.staffIds) ||
            session.staffIds.length === 0 ||
            !isValidTime(session.startTime) ||
            !isValidTime(session.endTime) ||
            !session.sessionType ||
            typeof session.topic !== "string" ||
            !session.topic.trim()
        ) {
            return res.status(400).json({
                message: "Invalid session details"
            });
        }

        if (
            !session.staffIds.every(
                id => Number.isInteger(id) && id > 0
            ) ||
            new Set(session.staffIds).size !== session.staffIds.length
        ) {
            return res.status(400).json({
                message: "Invalid or duplicate staffIds"
            });
        }

        if (!Object.hasOwn(sessionTypeMap, session.sessionType)) {
            return res.status(400).json({
                message: "sessionType must be theory or lab"
            });
        }

        if (session.topic.trim().length > 255) {
            return res.status(400).json({
                message: "Topic cannot exceed 255 characters"
            });
        }

        if (toSeconds(session.endTime) <= toSeconds(session.startTime)) {
            return res.status(400).json({
                message: "endTime must be greater than startTime"
            });
        }
    }

    // 6. Generate dates based on workingDays

    const generatedDates = [];

    for (
        let date = new Date(start);
        date <= end;
        date.setUTCDate(date.getUTCDate() + 1)
    ) {

        const dayName = [
            "sunday",
            "monday",
            "tuesday",
            "wednesday",
            "thursday",
            "friday",
            "saturday"
        ][date.getUTCDay()];

        if (workingDays.includes(dayName)) {
            generatedDates.push(date.toISOString().slice(0, 10));
        }
    }

    if (generatedDates.length === 0) {
        return res.status(400).json({
            message: "No working days found in the selected date range"
        });
    }

    // 7. Validate staff IDs

    const allStaffIds = [
        ...new Set(sessions.flatMap(session => session.staffIds))
    ];

    db.query(
        `SELECT user_id
         FROM users
         WHERE user_id IN (?)
         AND role = 'STAFF'
         AND status = 'ACTIVE'`,
        [allStaffIds],
        (err, staffResult) => {

            if (err) {
                console.log("Staff validation error:", err);

                return res.status(500).json({
                    message: "Internal server error"
                });
            }

            if (staffResult.length !== allStaffIds.length) {
                return res.status(400).json({
                    message: "One or more staff members are invalid or inactive"
                });
            }

            // 8. Start transaction

            db.beginTransaction((err) => {

                if (err) {
                    console.log("Transaction error:", err);

                    return res.status(500).json({
                        message: "Internal server error"
                    });
                }

                const rollback = (message, status = 500) => {
                    return db.rollback(() => {
                        return res.status(status).json({
                            message
                        });
                    });
                };

                // 9. Insert weekly schedule

                const weeklySql = `
                    INSERT INTO weekly_schedules
                    (
                        course_id,
                        module_id,
                        start_date,
                        end_date,
                        working_days,
                        sessions,
                        created_by
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                `;

                const weeklyValues = [
                    Number(courseId),
                    Number(moduleId),
                    startDate,
                    endDate,
                    JSON.stringify(workingDays),
                    JSON.stringify(sessions),
                    req.user.user_id
                ];

                db.query(weeklySql, weeklyValues, (err, weeklyResult) => {

                    if (err) {
                        console.log("Weekly schedule error:", err);

                        return rollback(
                            err.code === "ER_NO_REFERENCED_ROW_2"
                                ? "Invalid course or module ID"
                                : "Failed to create weekly schedule",
                            err.code === "ER_NO_REFERENCED_ROW_2" ? 400 : 500
                        );
                    }

                    const weeklyScheduleId = weeklyResult.insertId;

                    // 10. Generate daily sessions

                    const dailySessions = [];

                    generatedDates.forEach(date => {

                        sessions.forEach(session => {

                            dailySessions.push({
                                date,
                                session
                            });

                        });

                    });

                    let sessionIndex = 0;
                    let assignmentCount = 0;

                    // 11. Insert each daily session

                    const insertNextSession = () => {

                        if (sessionIndex === dailySessions.length) {

                            return db.commit((err) => {

                                if (err) {
                                    console.log("Commit error:", err);

                                    return rollback(
                                        "Failed to save weekly schedule"
                                    );
                                }

                                return res.status(201).json({
                                    message: "Weekly schedule created successfully",
                                    weeklyScheduleId,
                                    generatedSessionCount: dailySessions.length,
                                    staffAssignmentCount: assignmentCount
                                });

                            });

                        }

                        const current = dailySessions[sessionIndex];

                        const scheduleSql = `
                            INSERT INTO schedules
                            (
                                weekly_schedule_id,
                                course_id,
                                module_id,
                                staff_id,
                                schedule_date,
                                start_time,
                                end_time,
                                session_type,
                                topic,
                                created_by
                            )
                            VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)
                        `;

                        const scheduleValues = [
                            weeklyScheduleId,
                            Number(courseId),
                            Number(moduleId),
                            current.date,
                            current.session.startTime,
                            current.session.endTime,
                            sessionTypeMap[current.session.sessionType],
                            current.session.topic.trim(),
                            req.user.user_id
                        ];

                        db.query(scheduleSql, scheduleValues, (err, scheduleResult) => {

                            if (err) {
                                console.log("Daily session error:", err);

                                return rollback(
                                    "Failed to generate daily sessions"
                                );
                            }

                            const scheduleId = scheduleResult.insertId;
                            const staffIds = current.session.staffIds;

                            // 12. Assign staff to the generated session

                            const insertNextStaff = (staffIndex) => {

                                if (staffIndex === staffIds.length) {
                                    sessionIndex++;
                                    return insertNextSession();
                                }

                                db.query(
                                    `INSERT INTO schedule_staff
                                     (schedule_id, staff_id)
                                     VALUES (?, ?)`,
                                    [scheduleId, staffIds[staffIndex]],
                                    (err) => {

                                        if (err) {
                                            console.log("Staff assignment error:", err);

                                            return rollback(
                                                "Failed to assign staff members"
                                            );
                                        }

                                        assignmentCount++;

                                        insertNextStaff(staffIndex + 1);

                                    }
                                );

                            };

                            insertNextStaff(0);

                        });

                    };

                    insertNextSession();

                });

            });

        }
    );

});


router.get("/all", authMiddleware, verifyAdmin, (req, res) => {

    const sql = `
        SELECT
            ws.weekly_schedule_id,
            ws.course_id,
            c.course_name,
            ws.module_id,
            m.module_name,
            ws.start_date,
            ws.end_date,
            ws.working_days,
            ws.sessions,
            ws.created_by,
            u.name AS created_by_name,
            ws.created_at,

            (
                SELECT COUNT(*)
                FROM schedules s
                WHERE s.weekly_schedule_id = ws.weekly_schedule_id
            ) AS generated_session_count,

            (
                SELECT COUNT(*)
                FROM schedules s
                JOIN schedule_staff ss
                    ON s.schedule_id = ss.schedule_id
                WHERE s.weekly_schedule_id = ws.weekly_schedule_id
            ) AS staff_assignment_count

        FROM weekly_schedules ws

        JOIN courses c
            ON ws.course_id = c.course_id

        JOIN modules m
            ON ws.module_id = m.module_id
            AND ws.course_id = m.course_id

        JOIN users u
            ON ws.created_by = u.user_id

        ORDER BY ws.created_at DESC
    `;

    db.query(sql, (err, result) => {

        if (err) {
            console.log("Get all weekly schedules error:", err);

            return res.status(500).json({
                message: "Internal server error"
            });
        }

        return res.status(200).json({
            message: "Weekly schedules fetched successfully",
            totalRecords: result.length,
            weeklySchedules: result
        });

    });

});


router.get("/:weeklyScheduleId", authMiddleware, verifyAdmin, (req, res) => {

    const { weeklyScheduleId } = req.params;

    if (!/^[1-9]\d*$/.test(weeklyScheduleId)) {
        return res.status(400).json({
            message: "Invalid weekly schedule ID"
        });
    }

    const sql = `
        SELECT
            ws.weekly_schedule_id,
            ws.course_id,
            c.course_name,
            ws.module_id,
            m.module_name,
            ws.start_date,
            ws.end_date,
            ws.working_days,
            ws.sessions,
            ws.created_by,
            u.name AS created_by_name,
            ws.created_at
        FROM weekly_schedules ws
        JOIN courses c ON ws.course_id = c.course_id
        JOIN modules m ON ws.module_id = m.module_id
        JOIN users u ON ws.created_by = u.user_id
        WHERE ws.weekly_schedule_id = ?
    `;

    db.query(sql, [weeklyScheduleId], (err, result) => {

        if (err) {
            return res.status(500).json({
                message: "Error fetching weekly schedule",
                error: err.message
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                message: "Weekly schedule not found"
            });
        }

        const weeklySchedule = result[0];

        const sessionSql = `
            SELECT
                s.schedule_id,
                s.schedule_date,
                s.start_time,
                s.end_time,
                s.session_type,
                s.topic,
                s.status,
                ss.staff_id,
                u.name AS staff_name
            FROM schedules s
            LEFT JOIN schedule_staff ss
                ON s.schedule_id = ss.schedule_id
            LEFT JOIN users u
                ON ss.staff_id = u.user_id
            WHERE s.weekly_schedule_id = ?
            ORDER BY s.schedule_date, s.start_time, ss.staff_id
        `;

        db.query(sessionSql, [weeklyScheduleId], (err, sessions) => {

            if (err) {
                return res.status(500).json({
                    message: "Error fetching generated sessions",
                    error: err.message
                });
            }

            return res.status(200).json({
                message: "Weekly schedule fetched successfully",
                weeklySchedule: weeklySchedule,
                generatedSessions: sessions
            });

        });

    });

});



router.put("/:weeklyScheduleId", authMiddleware, verifyAdmin, (req, res) => {

    const { weeklyScheduleId } = req.params;

    const {
        courseId,
        moduleId,
        startDate,
        endDate,
        workingDays,
        sessions
    } = req.body;

    const isValidDate = (date) => {
        if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return false;
        }

        const parsed = new Date(date + "T00:00:00Z");

        return !isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === date;
    };

    const sessionTypeMap = {
        theory: "THEORY",
        lab: "PRACTICAL"
    };

    const validDays = [
        "monday", "tuesday", "wednesday",
        "thursday", "friday", "saturday", "sunday"
    ];

    if (!/^[1-9]\d*$/.test(weeklyScheduleId)) {
        return res.status(400).json({
            message: "Invalid weekly schedule ID"
        });
    }

    if (
        !Number.isInteger(Number(courseId)) || Number(courseId) <= 0 ||
        !Number.isInteger(Number(moduleId)) || Number(moduleId) <= 0 ||
        !isValidDate(startDate) ||
        !isValidDate(endDate) ||
        endDate < startDate ||
        !Array.isArray(workingDays) ||
        workingDays.length === 0 ||
        !Array.isArray(sessions) ||
        sessions.length === 0
    ) {
        return res.status(400).json({
            message: "Invalid or missing weekly schedule details"
        });
    }

    const start = new Date(startDate + "T00:00:00Z");
    const end = new Date(endDate + "T00:00:00Z");

    const totalDays = Math.round((end - start) / 86400000) + 1;

    if (totalDays > 7) {
        return res.status(400).json({
            message: "Weekly schedule cannot exceed 7 consecutive days"
        });
    }

    if (
        workingDays.some(day =>
            typeof day !== "string" || !validDays.includes(day)
        ) ||
        new Set(workingDays).size !== workingDays.length
    ) {
        return res.status(400).json({
            message: "Invalid or duplicate working days"
        });
    }

    for (const session of sessions) {

        if (
            !session ||
            !Array.isArray(session.staffIds) ||
            session.staffIds.length === 0 ||
            session.staffIds.some(id =>
                !Number.isInteger(id) || id <= 0
            ) ||
            new Set(session.staffIds).size !== session.staffIds.length ||
            typeof session.startTime !== "string" ||
            typeof session.endTime !== "string" ||
            !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(session.startTime) ||
            !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(session.endTime) ||
            session.endTime <= session.startTime ||
            !sessionTypeMap[session.sessionType] ||
            typeof session.topic !== "string" ||
            !session.topic.trim()
        ) {
            return res.status(400).json({
                message: "Invalid session details"
            });
        }
    }

    const staffIds = [
        ...new Set(sessions.flatMap(session => session.staffIds))
    ];

    const checkSql = `
        SELECT weekly_schedule_id
        FROM weekly_schedules
        WHERE weekly_schedule_id = ?
    `;

    db.query(checkSql, [weeklyScheduleId], (err, result) => {

        if (err) {
            return res.status(500).json({
                message: "Error checking weekly schedule",
                error: err.message
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                message: "Weekly schedule not found"
            });
        }

        const logSql = `
            SELECT tl.log_id
            FROM teaching_logs tl
            JOIN schedules s ON tl.schedule_id = s.schedule_id
            WHERE s.weekly_schedule_id = ?
            LIMIT 1
        `;

        db.query(logSql, [weeklyScheduleId], (err, logs) => {

            if (err) {
                return res.status(500).json({
                    message: "Error checking teaching logs",
                    error: err.message
                });
            }

            if (logs.length > 0) {
                return res.status(400).json({
                    message: "Weekly schedule cannot be updated because teaching logs exist"
                });
            }

            const courseSql = `
                SELECT course_id
                FROM modules
                WHERE module_id = ? AND course_id = ?
            `;

            db.query(courseSql, [moduleId, courseId], (err, moduleResult) => {

                if (err) {
                    return res.status(500).json({
                        message: "Error validating course and module",
                        error: err.message
                    });
                }

                if (moduleResult.length === 0) {
                    return res.status(400).json({
                        message: "Invalid course or module"
                    });
                }

                const staffSql = `
                    SELECT user_id
                    FROM users
                    WHERE user_id IN (?)
                    AND role = 'STAFF'
                    AND status = 'ACTIVE'
                `;

                db.query(staffSql, [staffIds], (err, staffResult) => {

                    if (err) {
                        return res.status(500).json({
                            message: "Error validating staff",
                            error: err.message
                        });
                    }

                    if (staffResult.length !== staffIds.length) {
                        return res.status(400).json({
                            message: "One or more staff members are invalid or inactive"
                        });
                    }

                    db.beginTransaction((err) => {

                        if (err) {
                            return res.status(500).json({
                                message: "Could not start transaction",
                                error: err.message
                            });
                        }

                        const rollback = (message, error) => {
                            db.rollback(() => {
                                return res.status(500).json({
                                    message,
                                    error: error ? error.message : undefined
                                });
                            });
                        };

                        const updateSql = `
                            UPDATE weekly_schedules
                            SET course_id = ?,
                                module_id = ?,
                                start_date = ?,
                                end_date = ?,
                                working_days = ?,
                                sessions = ?
                            WHERE weekly_schedule_id = ?
                        `;

                        const updateValues = [
                            courseId,
                            moduleId,
                            startDate,
                            endDate,
                            JSON.stringify(workingDays),
                            JSON.stringify(sessions),
                            weeklyScheduleId
                        ];

                        db.query(updateSql, updateValues, (err) => {

                            if (err) {
                                return rollback("Error updating weekly schedule", err);
                            }

                            const deleteSql = `
                                DELETE FROM schedules
                                WHERE weekly_schedule_id = ?
                            `;

                            db.query(deleteSql, [weeklyScheduleId], (err) => {

                                if (err) {
                                    return rollback("Error deleting old sessions", err);
                                }

                                const dayNames = [
                                    "sunday", "monday", "tuesday",
                                    "wednesday", "thursday", "friday", "saturday"
                                ];

                                const dates = [];

                                for (
                                    let date = new Date(startDate + "T00:00:00Z");
                                    date <= new Date(endDate + "T00:00:00Z");
                                    date.setUTCDate(date.getUTCDate() + 1)
                                ) {
                                    const day = dayNames[date.getUTCDay()];

                                    if (workingDays.includes(day)) {
                                        dates.push(date.toISOString().slice(0, 10));
                                    }
                                }

                                const generatedSessions = [];

                                dates.forEach(date => {
                                    sessions.forEach(session => {
                                        generatedSessions.push({
                                            date,
                                            session
                                        });
                                    });
                                });

                                let index = 0;
                                let assignmentCount = 0;

                                const insertNextSession = () => {

                                    if (index >= generatedSessions.length) {

                                        return db.commit((err) => {

                                            if (err) {
                                                return rollback("Error committing weekly schedule", err);
                                            }

                                            return res.status(200).json({
                                                message: "Weekly schedule updated successfully",
                                                generatedSessions: generatedSessions.length,
                                                staffAssignments: assignmentCount
                                            });

                                        });
                                    }

                                    const item = generatedSessions[index];
                                    index++;

                                    const insertSql = `
                                        INSERT INTO schedules (
                                            course_id,
                                            module_id,
                                            staff_id,
                                            schedule_date,
                                            start_time,
                                            end_time,
                                            session_type,
                                            topic,
                                            status,
                                            created_by,
                                            weekly_schedule_id
                                        )
                                        VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'SCHEDULED', ?, ?)
                                    `;

                                    const insertValues = [
                                        courseId,
                                        moduleId,
                                        item.date,
                                        item.session.startTime,
                                        item.session.endTime,
                                        sessionTypeMap[item.session.sessionType],
                                        item.session.topic.trim(),
                                        req.user.user_id,
                                        weeklyScheduleId
                                    ];

                                    db.query(insertSql, insertValues, (err, insertResult) => {

                                        if (err) {
                                            return rollback("Error generating daily session", err);
                                        }

                                        const scheduleId = insertResult.insertId;

                                        const assignmentValues = item.session.staffIds.map(staffId => [
                                            scheduleId,
                                            staffId
                                        ]);

                                        const assignmentSql = `
                                            INSERT INTO schedule_staff (
                                                schedule_id,
                                                staff_id
                                            )
                                            VALUES ?
                                        `;

                                        db.query(assignmentSql, [assignmentValues], (err) => {

                                            if (err) {
                                                return rollback("Error assigning staff to session", err);
                                            }

                                            assignmentCount += assignmentValues.length;

                                            insertNextSession();

                                        });

                                    });

                                };

                                insertNextSession();

                            });

                        });

                    });

                });

            });

        });

    });

});


router.delete("/:weeklyScheduleId", authMiddleware, verifyAdmin, (req, res) => {

    const { weeklyScheduleId } = req.params;

    if (!/^[1-9]\d*$/.test(weeklyScheduleId)) {
        return res.status(400).json({
            message: "Invalid weekly schedule ID"
        });
    }

    const checkSql = `
        SELECT weekly_schedule_id
        FROM weekly_schedules
        WHERE weekly_schedule_id = ?
    `;

    db.query(checkSql, [weeklyScheduleId], (err, result) => {

        if (err) {
            return res.status(500).json({
                message: "Error checking weekly schedule",
                error: err.message
            });
        }

        if (result.length === 0) {
            return res.status(404).json({
                message: "Weekly schedule not found"
            });
        }

        const logSql = `
            SELECT tl.log_id
            FROM teaching_logs tl
            JOIN schedules s
                ON tl.schedule_id = s.schedule_id
            WHERE s.weekly_schedule_id = ?
            LIMIT 1
        `;

        db.query(logSql, [weeklyScheduleId], (err, logs) => {

            if (err) {
                return res.status(500).json({
                    message: "Error checking teaching logs",
                    error: err.message
                });
            }

            if (logs.length > 0) {
                return res.status(400).json({
                    message: "Weekly schedule cannot be deleted because teaching logs exist"
                });
            }

            db.beginTransaction((err) => {

                if (err) {
                    return res.status(500).json({
                        message: "Could not start transaction",
                        error: err.message
                    });
                }

                const rollback = (message, error) => {
                    return db.rollback(() => {
                        res.status(500).json({
                            message,
                            error: error.message
                        });
                    });
                };

                const deleteSessionsSql = `
                    DELETE FROM schedules
                    WHERE weekly_schedule_id = ?
                `;

                db.query(deleteSessionsSql, [weeklyScheduleId], (err, sessionResult) => {

                    if (err) {
                        return rollback("Error deleting generated sessions", err);
                    }

                    const deletedSessions = sessionResult.affectedRows;

                    const deleteWeeklySql = `
                        DELETE FROM weekly_schedules
                        WHERE weekly_schedule_id = ?
                    `;

                    db.query(deleteWeeklySql, [weeklyScheduleId], (err) => {

                        if (err) {
                            return rollback("Error deleting weekly schedule", err);
                        }

                        db.commit((err) => {

                            if (err) {
                                return rollback("Error committing deletion", err);
                            }

                            return res.status(200).json({
                                message: "Weekly schedule and its generated sessions deleted successfully",
                                deletedSessions: deletedSessions
                            });

                        });

                    });

                });

            });

        });

    });

});


module.exports = router;
