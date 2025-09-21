const User = require('../models/userModel');
const bcrypt = require('bcrypt')
const {createToken} = require('../middlewares/middleware');

const signUp = async (req, res) => {
console.log('sign')
    const { firstName, lastName, email } = req.body;

    if (!firstName ||!lastName|| !email ) {
      return res.status(400).json({ message: "All feilds should be filled" })
    }
    try {
      let existingUser;
      try {
        existingUser = await User.findOne({ email: email });
      } catch (err) {
        console.error(err);
      }
  
      if (existingUser) {
        if (existingUser.email == email) {
          return res.status(409).json({ message: "A User is already signUp with this email" })
        }
        
      }

   
  
   
      const user = new User({
        firstName,
        lastName,
        email,
        
      });
  
      await user.save();
      return res.status(201).json({ message: "Account Creation is success, Login to your account", data: user })

    } catch (err) {
      console.error(err)
      return res.status(400).json({ message: "Error in saving user in DB" });
    }
  }





const login = async (req, res) => {
    const { email } = req.body;
    
    if (!email) {
        return res.status(422).json({ message: "enter email" })
    }
  
    let loggedUser;
  
    try {
        loggedUser = await User.findOne({ email: email });
  
        
            
        const token = createToken(loggedUser._id);
        
        return res.status(200).json({ message: "Successfully logged in", data: loggedUser, token: token })
        
    } catch (err) {
        res.status(400).json({
            message: err.message
        })
    }
}

const getLoggedInUser = async (req, res) => {
  const userId = req.user._id;

  try {
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.status(200).json({ data: user });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  signUp,
  login,
 
  getLoggedInUser
};