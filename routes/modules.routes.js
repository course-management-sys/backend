const express = require("express");
const router = express.Router();
const db = require("../utils/database");

const authMiddleware = require("../middlewares/auth.middleware");
const verifyAdmin = require("../middlewares/role.middleware");
const verifyStaff = require("../middlewares/role.middleware")

router.post("/add", authMiddleware, verifyAdmin, async (req, res) => {
    const { course_id, module_name, description, planned_hours, status } = req.body;

    if (!course_id || !module_name || !description || planned_hours == null || !status) {
        return res.status(400).json({
            status: "error",
            message: "All fields are required"
        })
    }

    try {
        const sql = "insert into modules (course_id, module_name,description,planned_hours,status) values (?,?,?,?,?)";
        const values = [course_id, module_name, description, planned_hours, status];
        const [result] = await db.execute(sql, values);

        if (result.affectedRows === 1) {
            return res.status(201).json({
                status: "Success",
                message: "Module created successfully",
                Data: { module_id: result.insertId, course_id, module_name, description, planned_hours, status }
            })
        }
        else {
            return res.status(400).json({
                status: "Error",
                message: "Unable to create module"
            })
        }

    }
    catch (err) {

        console.log("MODULE ERROR:", err);

        if (err.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                status: "error",
                message: "Module already exists in this course"
            });
        }

        return res.status(500).json({
            status: { err },
            message: "Unable to create module"
        });
    }
})

router.get("/course/:courseId", authMiddleware, verifyAdmin,verifyStaff,async (req, res) => {
    const id = Number(req.params.courseId);
    if (!Number.isInteger(id) || id < 0) {
        return res.status(400).json({
            status: "Error",
            message: "Course id not valid"
        })
    }
    try {
        const [course] = await db.execute("select course_id from courses where course_id = ?", [id]);
        if (course.length === 0) {
            return res.status(404).json({
                status: "Error",
                message: "Course does not exist"
            })
        }

        const sql = "select * from modules where course_id = ?";
        const [result] = await db.execute(sql, [req.params.courseId]);
        if (result.length === 0) {
            return res.status(200).json({
                status: "success",
                message: "No modules found for this course"
            })
        }

        return res.status(200).json({
            status: "success",
            message: "modules retrived successfully",
            Data: result
        })

    }
    catch (err) {
        return res.status(500).json({
            status: "Error",
            message: "Unable to retrieve modules"
        })
    }


})


router.get("/:moduleId",authMiddleware,verifyAdmin,verifyStaff,async(req,res)=>{
    const id = Number(req.params.moduleId);
    if(!Number.isInteger(id) || id<=0){
        return res.status(400).json({
            status : "error",
            message : "Module id is invalid"
        })
    }

    try{
        const [module] = await db.execute("select module_id from modules where module_id = ?",[id]);
        if(module.length === 0){
            return res.status(404).json({
                status : "error",
                message : "module does not exist"
            })
        }

        const sql = "select * from modules where module_id = ?";
        const [result] = await db.execute(sql,[id]);
        if(result.length === 0){
            return res.status(200).json({
                status : "success",
                message : "No details found for this module"
            })
        }
        return res.status(200).json({
            status : "success",
            message : "data retrieved successfully",
            data : result[0]
        })


    }catch(err){
        return res.status(500).json({
            status : "error",
            message : "something went wrong"
        })
    }
})

router.put("/:moduleId",authMiddleware,verifyAdmin,async (req,res)=>{
    const id = Number(req.params.moduleId);
    const{module_name, description, planned_hours, status} = req.body;
    if(!Number.isInteger(id) || id<=0){
        return res.status(400).json({
            status : "error",
            message : "Module id is invalid"
        })
    }
    if(!module_name || !description || planned_hours<=0 || !status){
        return res.status(400).json({
            status : "error",
            message : "All fields are required"
        })
    }
    try{
        const sql = "update modules set module_name = ?,description = ?,planned_hours = ?,status = ? where module_id = ?";
        const [result] = await db.execute(sql,[module_name, description, planned_hours, status,id]);
        if(result.affectedRows === 0){
            return res.status(400).json({
                status : "error",
                message : "module does not exist"
            })
        }
        return res.status(200).json({
            status : "success",
            message : "module updated successfully",
            data : {
                id ,module_name,description,planned_hours,status
            }
        })

    }
    catch(err){
        return res.status(500).json({
                status : "error",
                message : "something went wrong"
            })
    }

})

router.delete("/:moduleId",authMiddleware,verifyAdmin,async (req,res)=>{
    const id = Number(req.params.moduleId);
    if(!Number.isInteger(id) || id<=0){
        return res.status(400).json({
            status : "error",
            message : "invalid module id"
        })
    }
    try{
        const sql = "delete from modules where module_id = ?";
        const [result] = await db.execute(sql,[id]);
        if(result.affectedRows === 0){
            return res.status(404).json({
                status : "error",
                message : "module does not exist"
            })
        }
        return res.status(200).json({
            status : "success",
            message : "module deleted successfully"
        })

    }
    catch(err){
        return res.status(500).json({
            status : "success",
            message : "something went wrong"
        })
    }
})

module.exports = router;