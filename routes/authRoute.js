const { signUp, login,  getLoggedInUser } = require('../controllers/userController');
//const { checkRole, checkToken, deleteToken } = require('../Middlewares/middleware');
//const upload = require('../Middlewares/multerConfig');

const authRoute = require('express').Router();
authRoute.post('/signup',signUp);
authRoute.post('/login',login);
module.exports = authRoute