-- Lines the server writes into a group, such as "… renamed the group".
ALTER TABLE "staff_group_messages" ADD COLUMN "system" BOOLEAN NOT NULL DEFAULT false;
