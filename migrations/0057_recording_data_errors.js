export const up = async (knex) => {
  await knex.schema.alterTable('recordings', (t) => {
    t.integer('data_errors')
    t.integer('recorded_s')
  })
}

export const down = async (knex) => {
  await knex.schema.alterTable('recordings', (t) => {
    t.dropColumn('data_errors')
    t.dropColumn('recorded_s')
  })
}
