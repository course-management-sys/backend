const express = require("express");
const router = express.Router();

const bcrypt = require("bcryptjs");
const db = require("../utils/database");

const authMiddleware = require("../middlewares/auth.middleware");
const verifyAdmin = require("../middlewares/role.middleware");


router.post("/add", authMiddleware, verifyAdmin, async (req, res) => {

    // 1. Get staff details from request body
    const { name, email, password, phone, designation } = req.body;

    // 2. Validate input
    if (!name || !email || !password || !phone || !designation) {
        return res.status(400).json({
            status: "error",
            message: "All fields are required"
        });
    }

    // 3. Check whether email already exists
    const sql = "SELECT * FROM users WHERE email = ?";

    db.query(sql, [email], async (err, data) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Database error"
            });
        }

        if (data.length > 0) {
            return res.status(409).json({
                status: "error",
                message: "Email already registered"
            });
        }

        try {

            // 4. Hash the password
            const hashedPassword = await bcrypt.hash(password, 10);

            // 5. Insert staff details
            const Sql = `
                INSERT INTO users
                (name, email, password, phone, designation, role, status)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `;

            const values = [
                name,
                email,
                hashedPassword,
                phone,
                designation,
                "STAFF",
                "ACTIVE"
            ];

            db.query(Sql, values, (err, data) => {

                if (err) {
                    return res.status(500).json({
                        status: "error",
                        message: "Unable to create staff"
                    });
                }

                // 6. Send response
                return res.status(201).json({
                    status: "success",
                    message: "Staff created successfully",
                    data: {
                        staffId: data.insertId,
                        name,
                        email,
                        phone,
                        designation,
                        role: "STAFF",
                        status: "ACTIVE"
                    }
                });

            });

        } catch (error) {

            return res.status(500).json({
                status: "error",
                message: "Password hashing failed"
            });

        }

    });

});


router.get("/all", authMiddleware, verifyAdmin, (req, res) => {

    // 1. SQL query to get all staff
    const sql = `
        SELECT user_id, name, email, phone, designation, role, status
        FROM users
        WHERE role = 'STAFF'
    `;

    // 2. Execute query
    db.query(sql, (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Database error"
            });
        }

        // 3. Send response
        return res.status(200).json({
            status: "success",
            message: "Staff fetched successfully",
            count: result.length,
            data: result
        });

    });

});


router.get("/:staffId", authMiddleware, verifyAdmin, (req,res) => {

    const staffId = req.params.staffId;

    const sql = `
        SELECT user_id, name, email, phone, designation, role, status
        FROM users
        WHERE user_id = ? AND role = 'STAFF'
    `;

    db.query(sql, [staffId], (err,data) => {
        if(err) {
            return res.status(500).json({
                status: "error",
                message: "Database error"
            });
        }

        if(data.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Staff not found"
            });
        }

        return res.status(200).json({
            status : "success",
            message : "staff fetched successfully",
            data : data[0]
        });
    });
});


router.put("/update/:staffId", authMiddleware, verifyAdmin, (req, res) => {

    // 1. Get staff ID from URL
    const staffId = req.params.staffId;

    // 2. Get updated details from request body
    const { name, email, phone, designation } = req.body;

    // 3. Validate input
    if (!name || !email || !phone || !designation) {
        return res.status(400).json({
            status: "error",
            message: "All fields are required"
        });
    }

    // 4. Check whether email is already used by another user
    const checkSql = `
        SELECT user_id FROM users
        WHERE email = ? AND user_id != ?
    `;

    db.query(checkSql, [email, staffId], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Database error"
            });
        }

        if (result.length > 0) {
            return res.status(409).json({
                status: "error",
                message: "Email already exists"
            });
        }

        // 5. Update staff details
        const updateSql = `
            UPDATE users
            SET name = ?, email = ?, phone = ?, designation = ?
            WHERE user_id = ? AND role = 'STAFF'
        `;

        const values = [name, email, phone, designation, staffId];

        db.query(updateSql, values, (err, updateResult) => {

            if (err) {
                return res.status(500).json({
                    status: "error",
                    message: "Unable to update staff"
                });
            }

            // 6. Check whether staff exists
            if (updateResult.affectedRows === 0) {
                return res.status(404).json({
                    status: "error",
                    message: "Staff not found"
                });
            }

            // 7. Send response
            return res.status(200).json({
                status: "success",
                message: "Staff updated successfully"
            });

        });

    });

});


router.delete("/deactivate/:staffId", authMiddleware, verifyAdmin, (req, res) => {

    const staffId = req.params.staffId;

    // Check whether staff exists
    const checkSql = `
        SELECT user_id, status
        FROM users
        WHERE user_id = ? AND role = 'STAFF'
    `;

    db.query(checkSql, [staffId], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Database error"
            });
        }

        // Check if staff exists
        if (result.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Staff not found"
            });
        }

        // Check if already inactive
        if (result[0].status === "INACTIVE") {
            return res.status(400).json({
                status: "error",
                message: "Staff is already inactive"
            });
        }

        // Update staff status
        const updateSql = `
            UPDATE users
            SET status = 'INACTIVE'
            WHERE user_id = ? AND role = 'STAFF'
        `;

        db.query(updateSql, [staffId], (err, updateResult) => {

            if (err) {
                return res.status(500).json({
                    status: "error",
                    message: "Failed to deactivate staff"
                });
            }

            return res.status(200).json({
                status: "success",
                message: "Staff deactivated successfully"
            });
        });
    });
});


router.put("/activate/:staffId", authMiddleware, verifyAdmin, (req, res) => {

    const staffId = req.params.staffId;

    // Check whether staff exists
    const checkSql = `
        SELECT user_id, status
        FROM users
        WHERE user_id = ? AND role = 'STAFF'
    `;

    db.query(checkSql, [staffId], (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Database error"
            });
        }

        // Check if staff exists
        if (result.length === 0) {
            return res.status(404).json({
                status: "error",
                message: "Staff not found"
            });
        }

        // Check if already active
        if (result[0].status === "ACTIVE") {
            return res.status(400).json({
                status: "error",
                message: "Staff is already active"
            });
        }

        // Update staff status
        const updateSql = `
            UPDATE users
            SET status = 'ACTIVE'
            WHERE user_id = ? AND role = 'STAFF'
        `;

        db.query(updateSql, [staffId], (err, updateResult) => {

            if (err) {
                return res.status(500).json({
                    status: "error",
                    message: "Failed to activate staff"
                });
            }

            return res.status(200).json({
                status: "success",
                message: "Staff activated successfully"
            });
        });
    });
});


module.exports = router;
