export const up = async (knex) => {
  await knex.schema.alterTable('recordings', (t) => {
    t.boolean('show_title_override_auto').notNullable().defaultTo(false)
  })
  await knex.schema.alterTable('series_title_variants', (t) => {
    t.string('series_title').nullable()
  })
}

export const down = async (knex) => {
  await knex('recordings').where({ show_title_override_auto: true }).update({ show_title_override: null })
  await knex.schema.alterTable('recordings', (t) => {
    t.dropColumn('show_title_override_auto')
  })
  await knex.schema.alterTable('series_title_variants', (t) => {
    t.dropColumn('series_title')
  })
}
