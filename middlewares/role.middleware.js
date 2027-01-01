const verifyAdmin = (req, res, next) => {

    if (req.user.role !== "ADMIN") {
        return res.status(403).json({
            status: "error",
            message: "Only Admin can access this API"
        });
    }

    next();
};

const verifyStaff = (req, res, next) => {

    if (req.user.role !== "STAFF") {
        return res.status(403).json({
            status: "error",
            message: "Only Staff can access this API"
        });
    }

    next();
};

module.exports = {
    verifyAdmin,
    verifyStaff
};