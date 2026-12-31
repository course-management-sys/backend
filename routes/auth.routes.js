const express = require("express");
const router = express.Router();

const db = require("../utils/database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

//login
router.post("/login", (req, res) => {
    console.log("Request body:", req.body);

    const { email, password } = req.body || {};

    if (!email || !password) {
        return res.status(400).json({
            status: "error",
            message: "Email and password are required"
        });
    }

    //const { email, password } = req.body;

    // 1. Validate input
    if (!email || !password) {
        return res.status(400).json({
            status: "error",
            message: "Email and password are required"
        });
    }

    // 2. Find user by email
    const sql = "SELECT * FROM users WHERE email = ?";

    db.query(sql, [email], async (err, result) => {

        if (err) {
            return res.status(500).json({
                status: "error",
                message: "Database error"
            });
        }

        // 3. Check if user exists
        if (result.length === 0) {
            return res.status(401).json({
                status: "error",
                message: "Invalid email or password"
            });
        }

        const user = result[0];

        // 4. Check account status
        if (user.status !== "ACTIVE") {
            return res.status(403).json({
                status: "error",
                message: "Your account is inactive"
            });
        }

        try {

            // 5. Compare password
            const isValid = await bcrypt.compare(
                password,
                user.password
            );

            if (!isValid) {
                return res.status(401).json({
                    status: "error",
                    message: "Invalid email or password"
                });
            }

            // 6. Generate JWT token
            const token = jwt.sign(
                {
                    user_id: user.user_id,
                    role: user.role
                },
                process.env.JWT_SECRET,
                {
                    expiresIn: process.env.JWT_EXPIRES_IN || "1d"
                }
            );

            // 7. Send response
            return res.status(200).json({
                status: "success",
                message: "Login successful",
                data: {
                    token: token,
                    user: {
                        user_id: user.user_id,
                        name: user.name,
                        email: user.email,
                        role: user.role
                    }
                }
            });

        } catch (error) {

            return res.status(500).json({
                status: "error",
                message: "Login failed"
            });

        }

    });

});


module.exports = router;
