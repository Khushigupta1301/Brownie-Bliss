const axios = require("axios");
const Otp = require("../models/Otp");

function isValidPhone(phone) {
  return typeof phone === "string" && /^\d{10}$/.test(phone);
}

function isValidOtp(otp) {
  return typeof otp === "string" && /^\d{6}$/.test(otp);
}

function sendValidationError(res, message, errors = {}) {
  return res.status(400).json({ success: false, message, errors });
}

function generateOTP() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

async function sendOtp(req, res) {
  try {
    const phone =
      typeof req.body?.phone === "string"
        ? req.body.phone.replace(/\D/g, "").trim()
        : "";

    if (!phone) {
      return sendValidationError(res, "Please enter a phone number", {
        phone: "Phone number is required",
      });
    }

    if (!isValidPhone(phone)) {
      return sendValidationError(res, "Please enter a valid phone number", {
        phone: "Enter a valid 10-digit phone number",
      });
    }

    await Otp.updateMany({ phone, used: false }, { used: true });

    const otp = generateOTP();
    const expires_at = new Date(Date.now() + 5 * 60 * 1000);

    await Otp.create({ phone, otp, expires_at });

    const apiKey = process.env.FAST2SMS_API_KEY;
    if (apiKey && apiKey !== "your_actual_api_key_here") {
      try {
        await axios.get("https://www.fast2sms.com/dev/bulkV2", {
          params: { route: "otp", variables_values: otp, numbers: phone },
          headers: { authorization: apiKey },
        });
        console.log(`✅ SMS sent to ${phone}`);
      } catch (smsErr) {
        console.error(
          "❌ Fast2SMS Error:",
          smsErr.response ? smsErr.response.data : smsErr.message,
        );
      }
    } else {
      console.log(`📱 [DEMO MODE] OTP for ${phone}: ${otp}`);
    }

    res.json({ success: true, message: "OTP sent successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
}

async function verifyOtp(req, res) {
  try {
    const phone =
      typeof req.body?.phone === "string"
        ? req.body.phone.replace(/\D/g, "").trim()
        : "";
    const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";

    if (!phone || !otp) {
      return sendValidationError(res, "Please fill in all required fields", {
        phone: phone ? undefined : "Phone number is required",
        otp: otp ? undefined : "OTP is required",
      });
    }

    if (!isValidPhone(phone)) {
      return sendValidationError(res, "Please enter a valid phone number", {
        phone: "Enter a valid 10-digit phone number",
      });
    }

    if (!isValidOtp(otp)) {
      return sendValidationError(res, "Please enter a valid OTP", {
        otp: "Enter the 6-digit OTP sent to your phone",
      });
    }

    const record = await Otp.findOne({
      phone,
      otp,
      used: false,
      expires_at: { $gt: new Date() },
    }).sort({ created_at: -1 });

    if (!record) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid or expired OTP" });
    }

    record.used = true;
    await record.save();

    res.json({ success: true, message: "OTP verified" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: "Server error" });
  }
}

module.exports = { sendOtp, verifyOtp };
