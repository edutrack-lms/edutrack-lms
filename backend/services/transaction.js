async function transaction(db, action) {
    const client = await db.connect();
    let began = false;
    let releaseError;
    try {
        await client.query('BEGIN');
        began = true;
        const result = await action(client);
        await client.query('COMMIT');
        return result;
    }
    catch (error) {
        if (began)
            try {
                await client.query('ROLLBACK');
            }
            catch (failure) {
                releaseError = failure;
            }
        throw error;
    }
    finally {
        client.release(releaseError);
    }
}
module.exports = { transaction };
