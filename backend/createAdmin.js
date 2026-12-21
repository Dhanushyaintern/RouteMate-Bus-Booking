
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";

dotenv.config();

const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  password: String,
  phone: String,
  role: {
    type: String,
    enum: ["admin", "staff", "user"],
    default: "user"
  }
});

const User = mongoose.model("User", userSchema);

async function createAdmin() {
  try {
    await mongoose.connect(
      process.env.MONGO_URI ||
      "mongodb://127.0.0.1:27017/bus_booking_db"
    );

    const email = "admin@routemate.com";
    const password = "Admin@123";

    const hashedPassword = await bcrypt.hash(password, 10);

    let admin = await User.findOne({ email });

    if (admin) {
      admin.role = "admin";
      admin.password = hashedPassword;
      await admin.save();
      console.log("Existing account updated as Admin.");
    } else {
      admin = await User.create({
        name: "RouteMate Admin",
        email,
        password: hashedPassword,
        role: "admin"
      });
      console.log("Admin account created successfully.");
    }

  } catch (error) {
    console.error("Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();
