const express = require('express');
const db = require("../utils/database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const router = express.Router();

const authMiddleware = require("../middlewares/auth.middleware");
const verifyAdmin = require("../middlewares/role.middleware");
const verifyStaff = require("../middlewares/role.middleware")

router.post('/add', authMiddleware, verifyAdmin, async(req, res) => {
    const {course_id, module_id, staff_id, schedule_date, start_time, end_time, session_type, topic, status, created_by} = req.body;

    if(!course_id || !module_id || !staff_id || !schedule_date || !start_time || !end_time || !session_type || !topic || !status){
        return res.status(400).json({
            status: "error",
            message: "All fields are required"
        })
    }

    try{
        const sql = `INSERT INTO schedules 
        (course_id, module_id, staff_id, schedule_date, start_time, end_time, session_type, topic, status, created_by) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

        const values = [course_id, module_id, staff_id, schedule_date, start_time, end_time, session_type, topic, status, created_by];

        db.query(sql, values, (err, data) => {

            if (err) {
                return res.status(500).json({
                    status: "error",
                    message: "Unable to create Schedule"
                });
                // return res.status(500).json({
                //     status: {err}
                // })
            }

            return res.status(201).json({
                status: "success",
                message: "Daily schedule created successfully",
                data: {
                        schedule_id: data.insertId
                    }
                });

            });

        
    }catch(error){
        return res.status(500).json({
            status: "error",
            message: "Something went wrong"
        })
    }
   
})  

router.get('/all', authMiddleware, verifyAdmin, async(req, res) => {
    try{
        const sql = `SELECT s.*, 
        c.course_name, 
        m.module_name, 
        u.name AS staff_name,
        u.email AS staff_email
        FROM schedules s 
        JOIN courses c 
        ON s.course_id = c.course_id
        JOIN modules m 
        ON s.module_id = m.module_id
        JOIN users u
        ON s.staff_id = u.user_id`;

        db.query(sql, (err, data) => {
            if(err){
                return res.status(500).json({
                    status: "error",
                    message: "Unable to get schedules"
                })
            }
            return res.status(200).json({
                status: "success",
                message: "Schedules retrieved successfully",
                data: data
            })
        })
    }catch(err){
        return res.status(500).json({
            status: "error",
            message: "Something went wrong"
        })
    }
})

router.get('/my', authMiddleware, verifyStaff, async(req, res) => {
    try{
        const staffId = req.user.user_id;

        const sql = `SELECT * FROM schedules WHERE staff_id = ?`;

        db.query(sql, [staffId], (err, data) => {
            if(err){
                return res.status(500).json({
                    status: "error",
                    message: "Unable to get schedule"
                })
            }
            return res.status(200).json({
                status: "success",
                message: "Schedules retrieved successfully",
                data: data
            })
        })
    }catch(err){
        return res.status(500).json({
            status: "error",
            message: "Something went wrong"
        })
    }
})

router.get('/:scheduleId', authMiddleware, verifyAdmin, verifyStaff, async(req, res) => {
    try{
        const sql = `SELECT * FROM schedules WHERE schedule_id = ?`;
        db.query(sql, req.params.scheduleId, (err, data) => {
            if(err){
                return res.status(500).json({
                    status: "error",
                    message: "Unable to get schedule"
                })
            }

            if(data.length == 0){
                return res.status(404).json({
                    status: "error",
                    message: "Schedule not found"
                })
            }

            return res.status(200).json({
                status: "Success",
                message: "Schedule retrieved successfully",
                data: data
            })
        })

    }catch(err){
        return res.status(500).json({
            status: "error",
            message: "Something went wrong"
        })
    }
})

router.put('/:scheduleId', authMiddleware, verifyAdmin, async(req, res) => {
    try{
        const {course_id, module_id, staff_id, schedule_date, start_time, end_time, session_type, topic, status, created_by} = req.body;
        const sql = `UPDATE schedules SET
        course_id = ?,
        module_id = ?,
        staff_id = ?,
        schedule_date = ?,
        start_time = ?,
        end_time = ?,
        session_type = ?,
        topic = ?,
        status = ?,
        created_by = ?
        WHERE schedule_id = ?;` 

        const values = [course_id, module_id, staff_id, schedule_date, start_time, end_time, session_type, topic, status, created_by, req.params.scheduleId];
        db.query(sql, values, (err, data) => {
            if(err){
                console.log(err);
                console.log(err.code);
                console.log(err.message);
                return res.status(500).json({
                    status: "error",
                    message: "Unable to update schedule"
                })
            }

            if(data.affectedRows == 0){
                return res.status(404).json({
                    status: "error",
                    message: "Schedule not found"
                })
            }

            return res.status(200).json({
                status: "Success",
                message: "Daily schedule updated successfully",
                data: data
            })
        })
    }catch(err){
        return res.status(500).json({
            status: "error",
            message: "something went wrong"
        })
    }
})

router.delete('/:scheduleId', authMiddleware, verifyAdmin, async(req, res) => {
    try{
        const sql = `DELETE FROM schedules WHERE schedule_id = ?`;
        db.query(sql, req.params.scheduleId, (error, result) => {
            if(result.affectedRows == 0){
                return res.status(404).json({
                    status: error,
                    message: "Schedule not found"
                })
            }

            return res.status(200).json({
                status: "success",
                message: "Daily schedule deleted successfully"
            })
        }) 
    }catch(err){
        return res.status(500).json({
            status: "error",
            message: "Something went wrong"
        })
    }
})
module.exports = router;
