const { z } = require('zod');

const chatSchema = {
  body: z
    .object({
      message: z
        .string()
        .trim()
        .min(1, 'Please enter a message for Campus AI.')
        .max(800, 'Message cannot exceed 800 characters.'),
    })
    .strict('Unexpected fields are not allowed.'),
};

module.exports = { chatSchema };
