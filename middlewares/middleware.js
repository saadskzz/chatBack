require('dotenv').config();
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');



const createToken = (id) => {
    return jwt.sign({ id }, process.env.JWTSECRET, { expiresIn: '1d' });
};

const checkToken = async (req, res, next) => {
    console.log('entered here');
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader) {
            return res.status(403).json({ message: "Login first" });
        }

        const token = authHeader.split(" ")[1]; 

        if (!token) {
            return res.status(403).json({ message: "A token is required" });
        }

       
        const decode = jwt.verify(token, process.env.JWTSECRET);
        const user = await User.findById(decode.id);
        
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        req.user = user;
        next();
        
    } catch (err) {
        return res.status(401).json({ message: "Error in the token checking", err });
    }
};

const checkRole = (requiredRoles) => async (req, res, next) => {
    try {
        const convertedRoles = requiredRoles.map(role => role.toLowerCase());
        const user = req.user;

        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        const userRole = user.role;
        if (!convertedRoles.includes(userRole.toLowerCase())) {
            return res.status(403).json({ message: "You are unauthorized" });
        }
        next();
    } catch (err) {
        return res.status(500).json({ message: 'Authorization error occurred', err });
    }
};



module.exports = { createToken, checkToken, checkRole};