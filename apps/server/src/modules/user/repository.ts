import type { User } from "@prisma/client";

import { prisma } from "../../shared/prisma";
import type { RegisterUserInput, UpdateUserInput } from "./dto";
import { findByEmail, usersNamed } from "./identity";

export interface IUserRepository {
  createUser(data: RegisterUserInput & { password: string }): Promise<User>;
  findUserByEmail(email: string): Promise<User | null>;
  findUserById(id: string): Promise<User | null>;
  /**
   * Every account a name typed at sign in can mean, the owner of the mail address first. More than
   * one only when an older version let somebody take a user name that is the address of another.
   */
  findSignInCandidates(name: string): Promise<User[]>;
  listUsers(): Promise<User[]>;
  updateUser(data: UpdateUserInput & { password?: string }): Promise<User>;
  deleteUser(id: string): Promise<User>;
  activateUser(id: string): Promise<User>;
}

export class PrismaUserRepository implements IUserRepository {
  async createUser(data: RegisterUserInput & { password: string }): Promise<User> {
    return prisma.user.create({
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        username: data.username,
        email: data.email,
        password: data.password,
        image: data.image,
        isAdmin: data.isAdmin,
      },
    });
  }

  async findUserByEmail(email: string): Promise<User | null> {
    return findByEmail(email);
  }

  async findUserById(id: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { id } });
  }

  async findSignInCandidates(name: string): Promise<User[]> {
    const users = await usersNamed(name);
    const rank = (user: User) => (user.email === name ? 0 : user.username === name ? 2 : 1);
    return [...users].sort((a, b) => rank(a) - rank(b));
  }

  async listUsers(): Promise<User[]> {
    return prisma.user.findMany();
  }

  async updateUser(data: UpdateUserInput & { password?: string }): Promise<User> {
    const { id, ...rest } = data;
    return prisma.user.update({
      where: { id },
      data: rest,
    });
  }

  async deleteUser(id: string): Promise<User> {
    return prisma.user.delete({ where: { id } });
  }

  async activateUser(id: string): Promise<User> {
    return prisma.user.update({
      where: { id },
      data: { isActive: true },
    });
  }
}
