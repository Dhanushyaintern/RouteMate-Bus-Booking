
import mongoose from "mongoose";

const busSchema = new mongoose.Schema({
  busName: {
    type: String,
    required: true
  },
  busNumber: {
    type: String,
    required: true,
    unique: true
  },
  busType: {
    type: String,
    default: "AC Seater"
  },
  totalSeats: {
    type: Number,
    default: 40,
    min: 1
  },
  from: {
    type: String,
    required: true
  },
  to: {
    type: String,
    required: true
  },
  departureTime: String,
  arrivalTime: String,
  fare: {
    type: Number,
    required: true,
    min: 0
  },
  status: {
    type: String,
    enum: ["Active", "Inactive"],
    default: "Active"
  }
}, {
  timestamps: true
});

const Bus = mongoose.model("Bus", busSchema);

export default Bus;
