import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../config/prisma";

export const register = async (req: Request, res: Response) => {
    try {
        const { name, email, password, role, organization } = req.body;

        if (!name || !email || !password || !role) {
            return res.status(400).json({
                message: "Please provide name, email, password and role"
            });
        }

        const allowedRoles = [
            "MANUFACTURER",
            "SUPPLIER",
            "CARRIER",
            "RETAILER",
            "CONSUMER"
        ];

        if (!allowedRoles.includes(role)) {
            return res.status(400).json({
                message: "Invalid role"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must be at least 8 characters"
            });
        }

        const existingUser = await prisma.user.findUnique({
            where: { email }
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const user = await prisma.$transaction(async (tx) => {
            const createdUser = await tx.user.create({
                data: {
                    name,
                    email,
                    passwordHash,
                    role,
                    organization
                },
                select: {
                    userId: true,
                    name: true,
                    email: true,
                    role: true,
                    organization: true
                }
            });

            if (role === "RETAILER") {
                await tx.retailer.create({
                    data: {
                        userId: createdUser.userId,
                        name: organization || name,
                        contactEmail: email
                    }
                });
            }

            return createdUser;
        });

        return res.status(201).json({
            message: "Registration successful",
            user
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: "Registration failed"
        });
    }
};

export const login = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const user = await prisma.user.findUnique({
            where: { email }
        });

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        if (user.status !== "ACTIVE") {
            return res.status(403).json({
                message: "Account is not active"
            });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const secret = process.env.JWT_SECRET;

        if (!secret) {
            throw new Error("JWT_SECRET is missing");
        }

        const token = jwt.sign(
            {
                userId: user.userId,
                role: user.role
            },
            secret,
            { expiresIn: "1d" }
        );

        return res.status(200).json({
            message: "Login successful",
            token,
            user: {
                userId: user.userId,
                name: user.name,
                email: user.email,
                role: user.role,
                organization: user.organization,
                status: user.status
            }
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: "Login failed"
        });
    }
};
