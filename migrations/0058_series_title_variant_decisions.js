export const up = async (knex) => {
  await knex.schema.createTable('series_title_variant_decisions', (t) => {
    t.increments('id').primary()
    t.string('series_key').notNullable()
    t.string('series_title').notNullable()
    t.string('title').notNullable()
    t.string('title_key').notNullable()
    t.string('decision').notNullable()
    t.boolean('notice_hidden').notNullable().defaultTo(false)
    t.timestamp('decided_at').defaultTo(knex.fn.now())
    t.unique(['series_key', 'title_key'])
  })
}

export const down = async (knex) => {
  await knex.schema.dropTableIfExists('series_title_variant_decisions')
}
