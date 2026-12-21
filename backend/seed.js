
import mongoose from "mongoose";
import dotenv from "dotenv";

import Bus from "./models/Bus.js";

dotenv.config();

const buses = [
  {
    busName: "SETC Express",
    busNumber: "TN01SETC101",
    busType: "AC Sleeper",
    totalSeats: 40,
    from: "Chennai",
    to: "Madurai",
    departureTime: "21:00",
    arrivalTime: "06:00",
    fare: 850
  },
  {
    busName: "KPN Travels",
    busNumber: "TN02KPN102",
    busType: "AC Sleeper",
    totalSeats: 40,
    from: "Chennai",
    to: "Coimbatore",
    departureTime: "20:30",
    arrivalTime: "05:30",
    fare: 950
  },
  {
    busName: "Parveen Travels",
    busNumber: "TN03PRV103",
    busType: "AC Seater",
    totalSeats: 40,
    from: "Chennai",
    to: "Trichy",
    departureTime: "07:00",
    arrivalTime: "13:00",
    fare: 550
  },
  {
    busName: "SRM Travels",
    busNumber: "TN04SRM104",
    busType: "AC Sleeper",
    totalSeats: 40,
    from: "Chennai",
    to: "Bangalore",
    departureTime: "22:00",
    arrivalTime: "06:00",
    fare: 1100
  },
  {
    busName: "Rathimeena Travels",
    busNumber: "TN05RTH105",
    busType: "AC Seater",
    totalSeats: 40,
    from: "Madurai",
    to: "Chennai",
    departureTime: "08:00",
    arrivalTime: "16:00",
    fare: 650
  },
  {
    busName: "Orange Travels",
    busNumber: "TN06ORG106",
    busType: "AC Sleeper",
    totalSeats: 40,
    from: "Chennai",
    to: "Hyderabad",
    departureTime: "19:30",
    arrivalTime: "07:30",
    fare: 1250
  },
  {
    busName: "SRS Travels",
    busNumber: "KA01SRS107",
    busType: "AC Sleeper",
    totalSeats: 40,
    from: "Bangalore",
    to: "Chennai",
    departureTime: "21:30",
    arrivalTime: "06:30",
    fare: 1050
  },
  {
    busName: "ABT Express",
    busNumber: "TN07ABT108",
    busType: "Non-AC Seater",
    totalSeats: 40,
    from: "Coimbatore",
    to: "Chennai",
    departureTime: "06:30",
    arrivalTime: "14:30",
    fare: 500
  },
  {
    busName: "YBM Travels",
    busNumber: "TN08YBM109",
    busType: "AC Sleeper",
    totalSeats: 40,
    from: "Chennai",
    to: "Salem",
    departureTime: "22:15",
    arrivalTime: "04:30",
    fare: 700
  },
  {
    busName: "Universal Travels",
    busNumber: "TN09UNI110",
    busType: "AC Seater",
    totalSeats: 40,
    from: "Thanjavur",
    to: "Chennai",
    departureTime: "20:00",
    arrivalTime: "05:00",
    fare: 750
  }
];

async function seedBuses() {
  try {
    await mongoose.connect(
      process.env.MONGO_URI ||
      "mongodb://127.0.0.1:27017/bus_booking_db"
    );

    console.log("MongoDB connected");

    const operations = buses.map((bus) => ({
      updateOne: {
        filter: { busNumber: bus.busNumber },
        update: { $set: bus },
        upsert: true
      }
    }));

    await Bus.bulkWrite(operations);

    console.log("10 sample buses added or updated successfully!");
  } catch (error) {
    console.error("Seeding error:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedBuses();
