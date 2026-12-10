const Customer = require("../models/Customer");
const Invoice = require("../models/Invoice");

// GET /api/customers
const getCustomers = async (req, res) => {
  try {
    const businessId = req.businessId;

    const customers = await Customer.find({ businessId })
      .sort({ createdAt: -1 })
      .lean();

    // Dynamically calculate accurate outstanding balance from active invoices
    const customerIds = customers.map((c) => c._id);
    const invoiceBalances = await Invoice.aggregate([
      {
        $match: {
          businessId,
          customerId: { $in: customerIds },
          status: { $ne: "cancelled" },
        },
      },
      {
        $group: {
          _id: "$customerId",
          totalOutstanding: { $sum: "$balanceDue" },
        },
      },
    ]);

    const balanceMap = {};
    invoiceBalances.forEach((item) => {
      balanceMap[item._id.toString()] = item.totalOutstanding;
    });

    const enrichedCustomers = customers.map((c) => ({
      ...c,
      id: c._id.toString(),
      outstanding: balanceMap[c._id.toString()] ?? c.outstanding ?? 0,
    }));

    return res.status(200).json({
      success: true,
      count: enrichedCustomers.length,
      data: enrichedCustomers,
    });
  } catch (error) {
    console.error("Get customers error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve customers",
    });
  }
};

// POST /api/customers
const createCustomer = async (req, res) => {
  try {
    const businessId = req.businessId;
    const { name, phone, email, city } = req.body;

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Customer name is required",
      });
    }

    if (!/^[A-Za-z ]+$/.test(name.trim())) {
      return res.status(400).json({
        success: false,
        message: "Customer name must contain letters and spaces only",
      });
    }

    if (typeof phone !== "string" || !/^[0-9]{10}$/.test(phone.trim())) {
      return res.status(400).json({
        success: false,
        message: "Phone number must contain exactly 10 digits",
      });
    }

    if (typeof city !== "string" || !city.trim()) {
      return res.status(400).json({
        success: false,
        message: "City is required",
      });
    }

    if (!/^[A-Za-z ]+$/.test(city.trim())) {
      return res.status(400).json({
        success: false,
        message: "City must contain letters and spaces only",
      });
    }

    if (email !== undefined && email !== null && typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email must be a valid string",
      });
    }

    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    // Check duplicate phone for this business
    const existing = await Customer.findOne({
      businessId,
      phone: phone.trim(),
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "A customer with this phone number already exists for your business",
      });
    }

    const customer = await Customer.create({
      businessId,
      name: name.trim(),
      phone: phone.trim(),
      email: cleanEmail,
      city: city ? city.trim() : "",
      outstanding: 0,
    });

    return res.status(201).json({
      success: true,
      message: "Customer created successfully",
      data: {
        ...customer.toObject(),
        id: customer._id.toString(),
      },
    });
  } catch (error) {
    console.error("Create customer error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create customer",
    });
  }
};

// PUT /api/customers/:id
const updateCustomer = async (req, res) => {
  try {
    const businessId = req.businessId;
    const { id } = req.params;
    const { name, phone, email, city } = req.body;

    const customer = await Customer.findOne({ _id: id, businessId });
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    const nextName = name !== undefined ? name : customer.name;
    const nextPhone = phone !== undefined ? phone : customer.phone;
    const nextCity = city !== undefined ? city : customer.city;

    if (typeof nextName !== "string" || !nextName.trim() || !/^[A-Za-z ]+$/.test(nextName.trim())) {
      return res.status(400).json({
        success: false,
        message: "Customer name must contain letters and spaces only",
      });
    }

    if (typeof nextPhone !== "string" || !/^[0-9]{10}$/.test(nextPhone.trim())) {
      return res.status(400).json({
        success: false,
        message: "Phone number must contain exactly 10 digits",
      });
    }

    if (typeof nextCity !== "string" || !nextCity.trim() || !/^[A-Za-z ]+$/.test(nextCity.trim())) {
      return res.status(400).json({
        success: false,
        message: "City must contain letters and spaces only",
      });
    }

    if (email !== undefined && email !== null && typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email must be a valid string",
      });
    }

    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : customer.email;
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    if (phone !== undefined && phone.trim() !== customer.phone) {
      const existing = await Customer.findOne({
        businessId,
        phone: phone.trim(),
        _id: { $ne: customer._id },
      });

      if (existing) {
        return res.status(409).json({
          success: false,
          message: "A customer with this phone number already exists for your business",
        });
      }
    }

    customer.name = nextName.trim();
    customer.phone = nextPhone.trim();
    customer.city = nextCity.trim();
    customer.email = cleanEmail;

    await customer.save();

    return res.status(200).json({
      success: true,
      message: "Customer updated successfully",
      data: {
        ...customer.toObject(),
        id: customer._id.toString(),
      },
    });
  } catch (error) {
    console.error("Update customer error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update customer",
    });
  }
};

// DELETE /api/customers/:id
const deleteCustomer = async (req, res) => {
  try {
    const businessId = req.businessId;
    const { id } = req.params;

    const customer = await Customer.findOneAndDelete({ _id: id, businessId });
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Customer deleted successfully",
    });
  } catch (error) {
    console.error("Delete customer error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete customer",
    });
  }
};

module.exports = {
  getCustomers,
  createCustomer,
  updateCustomer,
  deleteCustomer,
};
